package httpapi_test

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"

	"github.com/luke/pickup-games/services/api/internal/httpapi"
	"github.com/luke/pickup-games/services/api/internal/store"
)

const allowedOrigin = "https://beta.example.com"

func edgeServer(options httpapi.RouterOptions) http.Handler {
	if options.Verifier == nil {
		options.Verifier = tokenVerifier{
			"token-a": "subject-a",
			"token-b": "subject-b",
		}
	}
	return httpapi.NewRouter(store.NewMemoryStore(), options)
}

func requestFrom(t *testing.T, handler http.Handler, method, path, remoteAddress string, headers map[string]string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var requestBody bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&requestBody).Encode(body); err != nil {
			t.Fatalf("encode request: %v", err)
		}
	}
	request := httptest.NewRequest(method, path, &requestBody)
	request.RemoteAddr = remoteAddress
	request.Header.Set("Content-Type", "application/json")
	for name, value := range headers {
		request.Header.Set(name, value)
	}
	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	return recorder
}

func bearer(token string) map[string]string {
	return map[string]string{"Authorization": "Bearer " + token}
}

func TestCORSAllowsOnlyConfiguredOrigins(t *testing.T) {
	handler := edgeServer(httpapi.RouterOptions{AllowedOrigins: []string{allowedOrigin}})

	allowed := requestFrom(t, handler, http.MethodGet, "/healthz", "192.0.2.10:1234", map[string]string{
		"Origin": allowedOrigin,
	}, nil)
	if allowed.Code != http.StatusOK {
		t.Fatalf("allowed status = %d: %s", allowed.Code, allowed.Body.String())
	}
	if origin := allowed.Header().Get("Access-Control-Allow-Origin"); origin != allowedOrigin {
		t.Fatalf("allow origin = %q", origin)
	}
	if vary := allowed.Header().Values("Vary"); !strings.Contains(strings.Join(vary, ","), "Origin") {
		t.Fatalf("Vary = %v, want Origin", vary)
	}

	disallowed := requestFrom(t, handler, http.MethodGet, "/healthz", "192.0.2.10:1234", map[string]string{
		"Origin": "https://attacker.example",
	}, nil)
	if disallowed.Code != http.StatusForbidden {
		t.Fatalf("disallowed status = %d, want %d", disallowed.Code, http.StatusForbidden)
	}
	if origin := disallowed.Header().Get("Access-Control-Allow-Origin"); origin != "" {
		t.Fatalf("disallowed response exposed allow origin %q", origin)
	}
}

func TestCORSPreflightAllowsUnblockAndDoesNotAdvertiseDemoAuthInProduction(t *testing.T) {
	handler := edgeServer(httpapi.RouterOptions{AllowedOrigins: []string{allowedOrigin}})
	recorder := requestFrom(t, handler, http.MethodOptions, "/v1/safety/blocks/maya", "192.0.2.10:1234", map[string]string{
		"Origin":                         allowedOrigin,
		"Access-Control-Request-Method":  http.MethodDelete,
		"Access-Control-Request-Headers": "Authorization, Content-Type",
	}, nil)

	if recorder.Code != http.StatusNoContent {
		t.Fatalf("status = %d, want %d: %s", recorder.Code, http.StatusNoContent, recorder.Body.String())
	}
	if methods := recorder.Header().Get("Access-Control-Allow-Methods"); !strings.Contains(methods, http.MethodDelete) {
		t.Fatalf("methods = %q, want DELETE", methods)
	}
	headers := recorder.Header().Get("Access-Control-Allow-Headers")
	if !strings.Contains(headers, "Authorization") || strings.Contains(headers, "X-Demo-User") {
		t.Fatalf("allow headers = %q", headers)
	}
}

func TestEdgeAddsRequestIDAndSecurityHeaders(t *testing.T) {
	handler := edgeServer(httpapi.RouterOptions{})
	recorder := requestFrom(t, handler, http.MethodGet, "/healthz", "192.0.2.10:1234", map[string]string{
		"X-Request-ID": "release-check-123",
	}, nil)

	if requestID := recorder.Header().Get("X-Request-ID"); requestID != "release-check-123" {
		t.Fatalf("request ID = %q", requestID)
	}
	wantHeaders := map[string]string{
		"Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
		"Referrer-Policy":         "no-referrer",
		"X-Content-Type-Options":  "nosniff",
		"X-Frame-Options":         "DENY",
	}
	for name, want := range wantHeaders {
		if got := recorder.Header().Get(name); got != want {
			t.Errorf("%s = %q, want %q", name, got, want)
		}
	}
}

func TestOversizedRequestBodyReturnsPayloadTooLarge(t *testing.T) {
	handler := edgeServer(httpapi.RouterOptions{MaxBodyBytes: 128})
	recorder := requestFrom(t, handler, http.MethodPost, "/v1/events", "192.0.2.10:1234", bearer("token-a"), map[string]any{
		"game": "Cascadia", "title": "Body limit", "description": strings.Repeat("x", 256),
	})

	if recorder.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf("status = %d, want %d: %s", recorder.Code, http.StatusRequestEntityTooLarge, recorder.Body.String())
	}
	response := decodeJSON[errorResponse](t, recorder)
	if response.Code != "body_too_large" {
		t.Fatalf("code = %q, want body_too_large", response.Code)
	}
}

func TestRateLimitAppliesPerIPAcrossSubjects(t *testing.T) {
	handler := edgeServer(httpapi.RouterOptions{
		IPRateLimit:      httpapi.RateLimit{RequestsPerMinute: 1, Burst: 1},
		SubjectRateLimit: httpapi.RateLimit{RequestsPerMinute: 100, Burst: 100},
	})
	first := requestFrom(t, handler, http.MethodGet, "/v1/events", "192.0.2.10:1234", bearer("token-a"), nil)
	second := requestFrom(t, handler, http.MethodGet, "/v1/events", "192.0.2.10:5678", bearer("token-b"), nil)

	if first.Code != http.StatusOK || second.Code != http.StatusTooManyRequests {
		t.Fatalf("statuses = %d, %d, want 200, 429", first.Code, second.Code)
	}
	assertRetryAfter(t, second)
}

func TestRateLimitAppliesPerSubjectAcrossIPs(t *testing.T) {
	handler := edgeServer(httpapi.RouterOptions{
		IPRateLimit:      httpapi.RateLimit{RequestsPerMinute: 100, Burst: 100},
		SubjectRateLimit: httpapi.RateLimit{RequestsPerMinute: 1, Burst: 1},
	})
	first := requestFrom(t, handler, http.MethodGet, "/v1/events", "192.0.2.10:1234", bearer("token-a"), nil)
	second := requestFrom(t, handler, http.MethodGet, "/v1/events", "192.0.2.11:1234", bearer("token-a"), nil)

	if first.Code != http.StatusOK || second.Code != http.StatusTooManyRequests {
		t.Fatalf("statuses = %d, %d, want 200, 429", first.Code, second.Code)
	}
	assertRetryAfter(t, second)
}

func TestTrustedProxyRateLimitIsolatesForwardedClients(t *testing.T) {
	_, trustedProxy, err := net.ParseCIDR("10.0.0.0/8")
	if err != nil {
		t.Fatal(err)
	}
	handler := edgeServer(httpapi.RouterOptions{
		TrustedProxies:   []*net.IPNet{trustedProxy},
		IPRateLimit:      httpapi.RateLimit{RequestsPerMinute: 1, Burst: 1},
		SubjectRateLimit: httpapi.RateLimit{RequestsPerMinute: 100, Burst: 100},
	})
	proxyAddress := "10.0.0.5:443"
	attacker := requestFrom(t, handler, http.MethodGet, "/v1/events", proxyAddress, map[string]string{
		"X-Forwarded-For": "198.51.100.10, 10.0.0.6",
	}, nil)
	legitimate := requestFrom(t, handler, http.MethodGet, "/v1/events", proxyAddress, map[string]string{
		"Authorization":   "Bearer token-b",
		"X-Forwarded-For": "198.51.100.11, 10.0.0.6",
	}, nil)
	attackerRetry := requestFrom(t, handler, http.MethodGet, "/v1/events", proxyAddress, map[string]string{
		"Authorization":   "Bearer token-a",
		"X-Forwarded-For": "198.51.100.10, 10.0.0.6",
	}, nil)

	if attacker.Code != http.StatusUnauthorized || legitimate.Code != http.StatusOK || attackerRetry.Code != http.StatusTooManyRequests {
		t.Fatalf("statuses = %d, %d, %d, want 401, 200, 429", attacker.Code, legitimate.Code, attackerRetry.Code)
	}
}

func TestUntrustedPeerCannotSpoofForwardedClientIP(t *testing.T) {
	_, trustedProxy, err := net.ParseCIDR("10.0.0.0/8")
	if err != nil {
		t.Fatal(err)
	}
	handler := edgeServer(httpapi.RouterOptions{
		TrustedProxies:   []*net.IPNet{trustedProxy},
		IPRateLimit:      httpapi.RateLimit{RequestsPerMinute: 1, Burst: 1},
		SubjectRateLimit: httpapi.RateLimit{RequestsPerMinute: 100, Burst: 100},
	})
	first := requestFrom(t, handler, http.MethodGet, "/v1/events", "192.0.2.10:1234", map[string]string{
		"X-Forwarded-For": "198.51.100.10",
	}, nil)
	second := requestFrom(t, handler, http.MethodGet, "/v1/events", "192.0.2.10:5678", map[string]string{
		"Authorization":   "Bearer token-a",
		"X-Forwarded-For": "198.51.100.11",
	}, nil)

	if first.Code != http.StatusUnauthorized || second.Code != http.StatusTooManyRequests {
		t.Fatalf("statuses = %d, %d, want 401, 429", first.Code, second.Code)
	}
}

func TestStructuredRequestLogOmitsCredentialsAndBody(t *testing.T) {
	var logs bytes.Buffer
	logger := slog.New(slog.NewJSONHandler(&logs, nil))
	handler := edgeServer(httpapi.RouterOptions{Logger: logger})
	body := map[string]any{
		"game": "Cascadia", "title": "Private log contract", "description": "Do not log this body.",
		"startsAt": "2026-08-05T18:30:00-04:00", "durationMinutes": 90,
		"neighborhood": "Leslieville", "venueName": "Boxcar Social", "exactAddress": "99 Private Street",
		"capacity": 4, "admissionPolicy": "approval", "difficulty": "Easy", "teachingLevel": "Rules taught",
	}
	recorder := requestFrom(t, handler, http.MethodPost, "/v1/events", "192.0.2.10:1234", map[string]string{
		"Authorization": "Bearer token-a",
		"X-Request-ID":  "log-contract-123",
	}, body)
	if recorder.Code != http.StatusCreated {
		t.Fatalf("status = %d: %s", recorder.Code, recorder.Body.String())
	}

	output := logs.String()
	for _, secret := range []string{"token-a", "99 Private Street", "Do not log this body"} {
		if strings.Contains(output, secret) {
			t.Fatalf("request log exposed %q: %s", secret, output)
		}
	}
	for _, expected := range []string{"log-contract-123", "POST", "/v1/events", strconv.Itoa(http.StatusCreated)} {
		if !strings.Contains(output, expected) {
			t.Fatalf("request log missing %q: %s", expected, output)
		}
	}
}

func assertRetryAfter(t *testing.T, recorder *httptest.ResponseRecorder) {
	t.Helper()
	seconds, err := strconv.Atoi(recorder.Header().Get("Retry-After"))
	if err != nil || seconds < 1 {
		t.Fatalf("Retry-After = %q", recorder.Header().Get("Retry-After"))
	}
}
