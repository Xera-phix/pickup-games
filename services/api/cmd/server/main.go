package main

import (
	"context"
	"errors"
	"fmt"
	"log"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/luke/pickup-games/services/api/internal/auth"
	"github.com/luke/pickup-games/services/api/internal/config"
	"github.com/luke/pickup-games/services/api/internal/httpapi"
	"github.com/luke/pickup-games/services/api/internal/store"
)

func main() {
	if err := runCommand(os.Args[1:]); err != nil {
		log.Fatal(err)
	}
}

func runCommand(args []string) error {
	if len(args) == 0 {
		return run()
	}
	if len(args) == 2 && args[0] == "healthcheck" {
		return checkHealth(context.Background(), args[1])
	}
	return errors.New("usage: pickup-games-api [healthcheck <url>]")
}

func checkHealth(ctx context.Context, endpoint string) error {
	ctx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()

	request, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return fmt.Errorf("create healthcheck request: %w", err)
	}
	response, err := http.DefaultClient.Do(request)
	if err != nil {
		return fmt.Errorf("healthcheck request: %w", err)
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("healthcheck returned %s", response.Status)
	}
	return nil
}

func run() error {
	configuration, err := config.Load(os.Getenv)
	if err != nil {
		return fmt.Errorf("configuration: %w", err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	var dataStore store.Store = store.NewMemoryStore()
	if configuration.DatabaseURL != "" {
		postgresStore, err := store.NewPostgresStore(ctx, configuration.DatabaseURL)
		if err != nil {
			return fmt.Errorf("initialize PostgreSQL persistence from DATABASE_URL: %w", err)
		}
		defer postgresStore.Close()
		dataStore = postgresStore
		log.Print("Pickup Games API persistence: PostgreSQL")
	} else {
		log.Print("Pickup Games API persistence: in-memory (set DATABASE_URL for PostgreSQL)")
	}

	var verifier auth.Verifier
	if configuration.SupabaseIssuer != "" {
		verifier, err = auth.NewRemoteVerifier(ctx, configuration.SupabaseIssuer, configuration.SupabaseJWTAudience)
		if err != nil {
			return fmt.Errorf("initialize Supabase authentication: %w", err)
		}
	}

	server := &http.Server{
		Addr: configuration.APIAddress,
		Handler: httpapi.NewRouter(dataStore, httpapi.RouterOptions{
			Verifier:       verifier,
			AllowDemoAuth:  configuration.AllowDemoAuth,
			AllowedOrigins: configuration.AllowedOrigins,
			TrustedProxies: configuration.TrustedProxies,
			Logger:         slog.Default(),
		}),
		ReadHeaderTimeout: 5 * time.Second,
	}
	serveErrors := make(chan error, 1)
	go func() {
		err := server.ListenAndServe()
		if errors.Is(err, http.ErrServerClosed) {
			err = nil
		}
		serveErrors <- err
	}()

	log.Printf("Pickup Games API listening on %s (%s)", configuration.APIAddress, configuration.Environment)
	select {
	case err := <-serveErrors:
		return err
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		shutdownErr := server.Shutdown(shutdownCtx)
		serveErr := <-serveErrors
		return errors.Join(shutdownErr, serveErr)
	}
}
