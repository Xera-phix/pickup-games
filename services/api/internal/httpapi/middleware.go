package httpapi

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"log/slog"
	"math"
	"net"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"golang.org/x/time/rate"
)

var corsMethods = []string{http.MethodGet, http.MethodPost, http.MethodPatch, http.MethodDelete}

func withCORS(options RouterOptions, next http.Handler) http.Handler {
	allowedOrigins := make(map[string]struct{}, len(options.AllowedOrigins))
	for _, origin := range options.AllowedOrigins {
		allowedOrigins[origin] = struct{}{}
	}
	allowedHeaders := map[string]string{
		"authorization": "Authorization",
		"content-type":  "Content-Type",
	}
	if options.AllowDemoAuth {
		allowedHeaders["x-demo-user"] = "X-Demo-User"
	}

	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		origin := request.Header.Get("Origin")
		if origin == "" {
			next.ServeHTTP(writer, request)
			return
		}

		writer.Header().Add("Vary", "Origin")
		if _, allowed := allowedOrigins[origin]; !allowed {
			writeJSON(writer, http.StatusForbidden, map[string]string{
				"code": "origin_forbidden", "message": "This browser origin is not allowed.",
			})
			return
		}
		writer.Header().Set("Access-Control-Allow-Origin", origin)

		if request.Method != http.MethodOptions {
			next.ServeHTTP(writer, request)
			return
		}

		writer.Header().Add("Vary", "Access-Control-Request-Method")
		writer.Header().Add("Vary", "Access-Control-Request-Headers")
		requestedMethod := strings.ToUpper(strings.TrimSpace(request.Header.Get("Access-Control-Request-Method")))
		if !slices.Contains(corsMethods, requestedMethod) {
			writeJSON(writer, http.StatusForbidden, map[string]string{
				"code": "preflight_forbidden", "message": "This browser request is not allowed.",
			})
			return
		}

		for _, requestedHeader := range strings.Split(request.Header.Get("Access-Control-Request-Headers"), ",") {
			requestedHeader = strings.ToLower(strings.TrimSpace(requestedHeader))
			if requestedHeader == "" {
				continue
			}
			if _, allowed := allowedHeaders[requestedHeader]; !allowed {
				writeJSON(writer, http.StatusForbidden, map[string]string{
					"code": "preflight_forbidden", "message": "This browser request is not allowed.",
				})
				return
			}
		}

		writer.Header().Set("Access-Control-Allow-Methods", strings.Join(corsMethods, ", "))
		responseHeaders := []string{"Authorization", "Content-Type"}
		if options.AllowDemoAuth {
			responseHeaders = append(responseHeaders, "X-Demo-User")
		}
		writer.Header().Set("Access-Control-Allow-Headers", strings.Join(responseHeaders, ", "))
		writer.WriteHeader(http.StatusNoContent)
	})
}

type requestIDContextKey struct{}

var fallbackRequestID atomic.Uint64

type responseMetrics struct {
	http.ResponseWriter
	status int
	bytes  int
}

type rateLimitEntry struct {
	limiter  *rate.Limiter
	lastSeen time.Time
}

type keyedRateLimiter struct {
	mu                sync.Mutex
	entries           map[string]*rateLimitEntry
	limit             rate.Limit
	requestsPerMinute int
	burst             int
	maxKeys           int
	now               func() time.Time
}

func newKeyedRateLimiter(configured, fallback RateLimit) *keyedRateLimiter {
	policy := configured
	if policy.RequestsPerMinute <= 0 || policy.Burst <= 0 {
		policy.RequestsPerMinute = fallback.RequestsPerMinute
		policy.Burst = fallback.Burst
	}
	if policy.MaxKeys <= 0 {
		policy.MaxKeys = fallback.MaxKeys
	}
	return &keyedRateLimiter{
		entries:           make(map[string]*rateLimitEntry),
		limit:             rate.Limit(float64(policy.RequestsPerMinute) / 60),
		requestsPerMinute: policy.RequestsPerMinute,
		burst:             policy.Burst,
		maxKeys:           policy.MaxKeys,
		now:               time.Now,
	}
}

func (limiter *keyedRateLimiter) allow(key string) (bool, int) {
	now := limiter.now()
	limiter.mu.Lock()
	defer limiter.mu.Unlock()

	entry := limiter.entries[key]
	if entry == nil {
		limiter.makeRoom(now)
		entry = &rateLimitEntry{limiter: rate.NewLimiter(limiter.limit, limiter.burst)}
		limiter.entries[key] = entry
	}
	entry.lastSeen = now
	if entry.limiter.AllowN(now, 1) {
		return true, 0
	}
	retryAfter := int(math.Ceil(60 / float64(limiter.requestsPerMinute)))
	if retryAfter < 1 {
		retryAfter = 1
	}
	return false, retryAfter
}

func (limiter *keyedRateLimiter) makeRoom(now time.Time) {
	if len(limiter.entries) < limiter.maxKeys {
		return
	}
	var oldestKey string
	var oldest time.Time
	for key, entry := range limiter.entries {
		if now.Sub(entry.lastSeen) >= 10*time.Minute {
			delete(limiter.entries, key)
			continue
		}
		if oldestKey == "" || entry.lastSeen.Before(oldest) {
			oldestKey = key
			oldest = entry.lastSeen
		}
	}
	if len(limiter.entries) >= limiter.maxKeys && oldestKey != "" {
		delete(limiter.entries, oldestKey)
	}
}

func (writer *responseMetrics) WriteHeader(status int) {
	if writer.status != 0 {
		return
	}
	writer.status = status
	writer.ResponseWriter.WriteHeader(status)
}

func (writer *responseMetrics) Write(data []byte) (int, error) {
	if writer.status == 0 {
		writer.WriteHeader(http.StatusOK)
	}
	written, err := writer.ResponseWriter.Write(data)
	writer.bytes += written
	return written, err
}

func (writer *responseMetrics) Unwrap() http.ResponseWriter {
	return writer.ResponseWriter
}

func withRequestMetadata(logger *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		requestID := validRequestID(request.Header.Get("X-Request-ID"))
		if requestID == "" {
			requestID = newRequestID()
		}
		writer.Header().Set("X-Request-ID", requestID)
		request = request.WithContext(context.WithValue(request.Context(), requestIDContextKey{}, requestID))

		started := time.Now()
		metrics := &responseMetrics{ResponseWriter: writer}
		next.ServeHTTP(metrics, request)
		if metrics.status == 0 {
			metrics.status = http.StatusOK
		}
		if logger != nil {
			logger.InfoContext(request.Context(), "http request completed",
				"request_id", requestID,
				"method", request.Method,
				"path", request.URL.Path,
				"status", metrics.status,
				"response_bytes", metrics.bytes,
				"duration_ms", time.Since(started).Milliseconds(),
			)
		}
	})
}

func withSecurityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		writer.Header().Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
		writer.Header().Set("Permissions-Policy", "camera=(), geolocation=(), microphone=()")
		writer.Header().Set("Referrer-Policy", "no-referrer")
		writer.Header().Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
		writer.Header().Set("X-Content-Type-Options", "nosniff")
		writer.Header().Set("X-Frame-Options", "DENY")
		if strings.HasPrefix(request.URL.Path, "/v1/") {
			writer.Header().Set("Cache-Control", "no-store")
		}
		next.ServeHTTP(writer, request)
	})
}

func validRequestID(value string) string {
	if value == "" || len(value) > 64 {
		return ""
	}
	for _, character := range value {
		if (character >= 'a' && character <= 'z') ||
			(character >= 'A' && character <= 'Z') ||
			(character >= '0' && character <= '9') ||
			character == '-' || character == '_' {
			continue
		}
		return ""
	}
	return value
}

func newRequestID() string {
	random := make([]byte, 16)
	if _, err := rand.Read(random); err == nil {
		return hex.EncodeToString(random)
	}
	return "fallback-" + strconv.FormatInt(time.Now().UnixNano(), 16) + "-" + strconv.FormatUint(fallbackRequestID.Add(1), 16)
}

func remoteIP(request *http.Request, trustedProxies []*net.IPNet) string {
	host, _, err := net.SplitHostPort(request.RemoteAddr)
	if err != nil {
		host = request.RemoteAddr
	}
	peer := net.ParseIP(host)
	if peer == nil || !containsIP(trustedProxies, peer) {
		return host
	}

	forwardedFor := strings.Split(request.Header.Get("X-Forwarded-For"), ",")
	for index := len(forwardedFor) - 1; index >= 0; index-- {
		candidate := net.ParseIP(strings.TrimSpace(forwardedFor[index]))
		if candidate == nil {
			return host
		}
		if !containsIP(trustedProxies, candidate) {
			return candidate.String()
		}
	}
	return host
}

func containsIP(networks []*net.IPNet, address net.IP) bool {
	for _, network := range networks {
		if network.Contains(address) {
			return true
		}
	}
	return false
}

func withBodyLimit(maxBytes int64, next http.Handler) http.Handler {
	if maxBytes <= 0 {
		maxBytes = 1 << 20
	}
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		if request.ContentLength > maxBytes {
			writeBodyTooLarge(writer)
			return
		}
		request.Body = http.MaxBytesReader(writer, request.Body, maxBytes)
		next.ServeHTTP(writer, request)
	})
}

func withIPRateLimit(limiter *keyedRateLimiter, trustedProxies []*net.IPNet, next http.Handler) http.Handler {
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		if strings.HasPrefix(request.URL.Path, "/v1/") {
			if allowed, retryAfter := limiter.allow(remoteIP(request, trustedProxies)); !allowed {
				writeRateLimited(writer, retryAfter)
				return
			}
		}
		next.ServeHTTP(writer, request)
	})
}

func withSubjectRateLimit(limiter *keyedRateLimiter, next http.Handler) http.Handler {
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		if allowed, retryAfter := limiter.allow(viewerID(request)); !allowed {
			writeRateLimited(writer, retryAfter)
			return
		}
		next.ServeHTTP(writer, request)
	})
}

func writeRateLimited(writer http.ResponseWriter, retryAfter int) {
	writer.Header().Set("Retry-After", strconv.Itoa(retryAfter))
	writeJSON(writer, http.StatusTooManyRequests, map[string]string{
		"code": "rate_limited", "message": "Too many requests. Try again shortly.",
	})
}
