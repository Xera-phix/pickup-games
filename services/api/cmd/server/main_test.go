package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestRunCommandHealthcheck(t *testing.T) {
	tests := []struct {
		name       string
		statusCode int
		wantError  bool
	}{
		{name: "healthy", statusCode: http.StatusOK},
		{name: "unhealthy", statusCode: http.StatusServiceUnavailable, wantError: true},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, _ *http.Request) {
				writer.WriteHeader(test.statusCode)
			}))
			defer server.Close()

			err := runCommand([]string{"healthcheck", server.URL})
			if (err != nil) != test.wantError {
				t.Fatalf("runCommand() error = %v, wantError %v", err, test.wantError)
			}
		})
	}
}

func TestRunFailsClosedBeforeListeningWhenEnvironmentIsMissing(t *testing.T) {
	t.Setenv("APP_ENV", "")
	t.Setenv("API_ADDRESS", "invalid-address")

	err := run()
	if err == nil || !strings.Contains(err.Error(), "APP_ENV") {
		t.Fatalf("run() error = %v, want APP_ENV configuration error", err)
	}
}
