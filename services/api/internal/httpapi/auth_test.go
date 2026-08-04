package httpapi_test

import (
	"context"
	"net/http"
	"testing"

	"github.com/luke/pickup-games/services/api/internal/auth"
	"github.com/luke/pickup-games/services/api/internal/httpapi"
	"github.com/luke/pickup-games/services/api/internal/store"
)

type tokenVerifier map[string]string

func (verifier tokenVerifier) Verify(_ context.Context, rawToken string) (string, error) {
	subject, exists := verifier[rawToken]
	if !exists {
		return "", auth.ErrInvalidToken
	}
	return subject, nil
}

func authenticatedServer() http.Handler {
	return httpapi.NewRouter(store.NewMemoryStore(), httpapi.RouterOptions{
		Verifier: tokenVerifier{"valid-token": "verified-user"},
	})
}

func TestHealthDoesNotRequireAuthentication(t *testing.T) {
	recorder := performRequestWithHeaders(t, authenticatedServer(), http.MethodGet, "/healthz", nil, nil)
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d: %s", recorder.Code, http.StatusOK, recorder.Body.String())
	}
}

func TestProtectedRoutesRequireValidBearerToken(t *testing.T) {
	tests := []struct {
		name    string
		headers map[string]string
	}{
		{name: "missing", headers: nil},
		{name: "malformed scheme", headers: map[string]string{"Authorization": "Basic credentials"}},
		{name: "invalid token", headers: map[string]string{"Authorization": "Bearer invalid-token"}},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			recorder := performRequestWithHeaders(t, authenticatedServer(), http.MethodGet, "/v1/events", test.headers, nil)
			if recorder.Code != http.StatusUnauthorized {
				t.Fatalf("status = %d, want %d: %s", recorder.Code, http.StatusUnauthorized, recorder.Body.String())
			}
			response := decodeJSON[errorResponse](t, recorder)
			if response.Code != "unauthorized" {
				t.Fatalf("code = %q, want unauthorized", response.Code)
			}
		})
	}
}

func TestProductionRejectsDemoAndAmbiguousIdentityHeaders(t *testing.T) {
	tests := []map[string]string{
		{"X-Demo-User": "impersonated-user"},
		{"Authorization": "Bearer valid-token", "X-Demo-User": "impersonated-user"},
	}
	for _, headers := range tests {
		recorder := performRequestWithHeaders(t, authenticatedServer(), http.MethodGet, "/v1/events", headers, nil)
		if recorder.Code != http.StatusUnauthorized {
			t.Fatalf("headers = %v, status = %d, want %d", headers, recorder.Code, http.StatusUnauthorized)
		}
	}
}

func TestValidBearerSubjectOwnsCreatedEvent(t *testing.T) {
	body := map[string]any{
		"game": "Cascadia", "title": "Authenticated host table", "description": "Bearer subject contract.",
		"startsAt": "2026-08-05T18:30:00-04:00", "durationMinutes": 90,
		"neighborhood": "Leslieville", "venueName": "Boxcar Social", "exactAddress": "4 Boulton Ave",
		"capacity": 4, "admissionPolicy": "approval", "difficulty": "Easy to learn", "teachingLevel": "Rules taught",
	}
	recorder := performRequestWithHeaders(t, authenticatedServer(), http.MethodPost, "/v1/events", map[string]string{
		"Authorization": "Bearer valid-token",
	}, body)
	if recorder.Code != http.StatusCreated {
		t.Fatalf("status = %d, want %d: %s", recorder.Code, http.StatusCreated, recorder.Body.String())
	}
	event := decodeJSON[eventResponse](t, recorder)
	if event.Host.ID != "verified-user" {
		t.Fatalf("host ID = %q, want verified-user", event.Host.ID)
	}
}

func TestDemoIdentityRequiresExplicitDevelopmentSwitch(t *testing.T) {
	disabled := httpapi.NewRouter(store.NewMemoryStore(), httpapi.RouterOptions{})
	denied := performRequest(t, disabled, http.MethodGet, "/v1/events", "dev-user", nil)
	if denied.Code != http.StatusUnauthorized {
		t.Fatalf("disabled demo status = %d, want %d", denied.Code, http.StatusUnauthorized)
	}

	enabled := httpapi.NewRouter(store.NewMemoryStore(), httpapi.RouterOptions{AllowDemoAuth: true})
	allowed := performRequest(t, enabled, http.MethodGet, "/v1/events", "dev-user", nil)
	if allowed.Code != http.StatusOK {
		t.Fatalf("enabled demo status = %d, want %d: %s", allowed.Code, http.StatusOK, allowed.Body.String())
	}
}

var _ auth.Verifier = tokenVerifier{}
