package httpapi

import (
	"context"
	"net/http"
	"strings"
)

type viewerContextKey struct{}

func authenticate(options RouterOptions, next http.Handler) http.Handler {
	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		demoHeaders := request.Header.Values("X-Demo-User")
		authorizationHeaders := request.Header.Values("Authorization")

		if len(demoHeaders) > 0 {
			if !options.AllowDemoAuth || len(demoHeaders) != 1 || len(authorizationHeaders) > 0 {
				writeUnauthorized(writer)
				return
			}
			subject := strings.TrimSpace(demoHeaders[0])
			if subject == "" || len(subject) > 128 {
				writeUnauthorized(writer)
				return
			}
			next.ServeHTTP(writer, request.WithContext(context.WithValue(request.Context(), viewerContextKey{}, subject)))
			return
		}

		if len(authorizationHeaders) != 1 || options.Verifier == nil {
			writeUnauthorized(writer)
			return
		}
		rawToken, valid := bearerToken(authorizationHeaders[0])
		if !valid {
			writeUnauthorized(writer)
			return
		}
		subject, err := options.Verifier.Verify(request.Context(), rawToken)
		subject = strings.TrimSpace(subject)
		if err != nil || subject == "" {
			writeUnauthorized(writer)
			return
		}
		next.ServeHTTP(writer, request.WithContext(context.WithValue(request.Context(), viewerContextKey{}, subject)))
	})
}

func bearerToken(value string) (string, bool) {
	parts := strings.Fields(value)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") || parts[1] == "" {
		return "", false
	}
	return parts[1], true
}

func viewerID(request *http.Request) string {
	subject, _ := request.Context().Value(viewerContextKey{}).(string)
	return subject
}

func writeUnauthorized(writer http.ResponseWriter) {
	writer.Header().Set("WWW-Authenticate", "Bearer")
	writeJSON(writer, http.StatusUnauthorized, map[string]string{
		"code": "unauthorized", "message": "Sign in to continue.",
	})
}
