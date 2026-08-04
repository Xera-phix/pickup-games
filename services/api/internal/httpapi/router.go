package httpapi

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net"
	"net/http"

	"github.com/luke/pickup-games/services/api/internal/auth"
	"github.com/luke/pickup-games/services/api/internal/domain"
	"github.com/luke/pickup-games/services/api/internal/store"
)

type api struct {
	store store.Store
}

type RouterOptions struct {
	Verifier         auth.Verifier
	AllowDemoAuth    bool
	AllowedOrigins   []string
	TrustedProxies   []*net.IPNet
	MaxBodyBytes     int64
	IPRateLimit      RateLimit
	SubjectRateLimit RateLimit
	Logger           *slog.Logger
}

type RateLimit struct {
	RequestsPerMinute int
	Burst             int
	MaxKeys           int
}

func NewRouter(dataStore store.Store, options RouterOptions) http.Handler {
	server := &api{store: dataStore}
	ipLimiter := newKeyedRateLimiter(options.IPRateLimit, RateLimit{
		RequestsPerMinute: 120, Burst: 30, MaxKeys: 4096,
	})
	subjectLimiter := newKeyedRateLimiter(options.SubjectRateLimit, RateLimit{
		RequestsPerMinute: 60, Burst: 20, MaxKeys: 4096,
	})
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", server.health)
	protected := http.NewServeMux()
	protected.HandleFunc("GET /v1/events", server.listEvents)
	protected.HandleFunc("POST /v1/events", server.createEvent)
	protected.HandleFunc("GET /v1/events/{id}", server.getEvent)
	protected.HandleFunc("POST /v1/events/{id}/join", server.joinEvent)
	protected.HandleFunc("POST /v1/events/{id}/leave", server.leaveEvent)
	protected.HandleFunc("POST /v1/events/{id}/cancel", server.cancelEvent)
	protected.HandleFunc("GET /v1/events/{id}/memberships", server.listEventMemberships)
	protected.HandleFunc("POST /v1/events/{id}/requests/{memberId}/decision", server.decideEventRequest)
	protected.HandleFunc("GET /v1/events/{id}/messages", server.listMessages)
	protected.HandleFunc("POST /v1/events/{id}/messages", server.addMessage)
	protected.HandleFunc("GET /v1/profile", server.getProfile)
	protected.HandleFunc("PATCH /v1/profile", server.updateProfile)
	protected.HandleFunc("GET /v1/preferences", server.getPreferences)
	protected.HandleFunc("PATCH /v1/preferences", server.updatePreferences)
	protected.HandleFunc("GET /v1/safety/blocks", server.listBlocks)
	protected.HandleFunc("POST /v1/safety/blocks/{targetId}", server.blockUser)
	protected.HandleFunc("DELETE /v1/safety/blocks/{targetId}", server.unblockUser)
	protected.HandleFunc("POST /v1/safety/reports", server.createConductReport)
	protected.HandleFunc("GET /v1/account/deletion-request", server.getAccountDeletionRequest)
	protected.HandleFunc("POST /v1/account/deletion-request", server.requestAccountDeletion)
	mux.Handle("/v1/", authenticate(options, withSubjectRateLimit(subjectLimiter, protected)))
	var handler http.Handler = mux
	handler = withBodyLimit(options.MaxBodyBytes, handler)
	handler = withIPRateLimit(ipLimiter, options.TrustedProxies, handler)
	handler = withCORS(options, handler)
	handler = withSecurityHeaders(handler)
	handler = withRequestMetadata(options.Logger, handler)
	return handler
}

func (server *api) health(writer http.ResponseWriter, _ *http.Request) {
	writeJSON(writer, http.StatusOK, map[string]string{"status": "ok"})
}

func (server *api) getEvent(writer http.ResponseWriter, request *http.Request) {
	event, err := server.store.GetEvent(request.Context(), request.PathValue("id"), viewerID(request))
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusOK, visibleEvent(event, viewerID(request)))
}

func (server *api) joinEvent(writer http.ResponseWriter, request *http.Request) {
	event, err := server.store.JoinEvent(request.Context(), request.PathValue("id"), viewerID(request))
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusOK, visibleEvent(event, viewerID(request)))
}

func (server *api) listMessages(writer http.ResponseWriter, request *http.Request) {
	messages, err := server.store.ListMessages(request.Context(), request.PathValue("id"), viewerID(request))
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusOK, map[string]any{"messages": messages})
}

func visibleEvent(event domain.GameEvent, userID string) domain.GameEvent {
	if event.Host.ID != userID && event.MembershipState != domain.MembershipConfirmed {
		event.ExactAddress = ""
	}
	return event
}

func writeStoreError(writer http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, store.ErrNotFound):
		writeJSON(writer, http.StatusNotFound, map[string]string{
			"code": "not_found", "message": "That game is no longer available.",
		})
	case errors.Is(err, store.ErrForbidden):
		writeJSON(writer, http.StatusForbidden, map[string]string{
			"code": "membership_required", "message": "Confirm a seat before opening event chat.",
		})
	case errors.Is(err, store.ErrNotHost):
		writeJSON(writer, http.StatusForbidden, map[string]string{
			"code": "host_required", "message": "Only the host can manage this game.",
		})
	case errors.Is(err, store.ErrSelfTarget):
		writeJSON(writer, http.StatusUnprocessableEntity, map[string]string{
			"code": "self_target", "message": "Choose another player.",
		})
	case errors.Is(err, store.ErrInteractionBlocked):
		writeJSON(writer, http.StatusForbidden, map[string]string{
			"code": "interaction_blocked", "message": "This interaction is not available.",
		})
	case errors.Is(err, store.ErrInvalid):
		writeValidationError(writer)
	default:
		writeJSON(writer, http.StatusInternalServerError, map[string]string{
			"code": "internal_error", "message": "The game could not be loaded. Try again.",
		})
	}
}

func writeJSON(writer http.ResponseWriter, status int, value any) {
	writer.Header().Set("Content-Type", "application/json; charset=utf-8")
	writer.WriteHeader(status)
	_ = json.NewEncoder(writer).Encode(value)
}
