package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"

	"github.com/luke/pickup-games/services/api/internal/domain"
)

func (server *api) listEvents(writer http.ResponseWriter, request *http.Request) {
	events, err := server.store.ListEvents(request.Context(), viewerID(request))
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	for index := range events {
		events[index] = visibleEvent(events[index], viewerID(request))
	}
	writeJSON(writer, http.StatusOK, map[string]any{"events": events})
}

func (server *api) createEvent(writer http.ResponseWriter, request *http.Request) {
	var input domain.CreateEventInput
	if err := readJSON(request, &input); err != nil {
		writeDecodeError(writer, err)
		return
	}
	event, err := server.store.CreateEvent(request.Context(), viewerID(request), input)
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusCreated, visibleEvent(event, viewerID(request)))
}

func (server *api) leaveEvent(writer http.ResponseWriter, request *http.Request) {
	event, err := server.store.LeaveEvent(request.Context(), request.PathValue("id"), viewerID(request))
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusOK, visibleEvent(event, viewerID(request)))
}

func (server *api) cancelEvent(writer http.ResponseWriter, request *http.Request) {
	event, err := server.store.CancelEvent(request.Context(), request.PathValue("id"), viewerID(request))
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusOK, visibleEvent(event, viewerID(request)))
}

func (server *api) listEventMemberships(writer http.ResponseWriter, request *http.Request) {
	memberships, err := server.store.ListEventMemberships(request.Context(), request.PathValue("id"), viewerID(request))
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusOK, map[string]any{"memberships": memberships})
}

func (server *api) decideEventRequest(writer http.ResponseWriter, request *http.Request) {
	var input struct {
		Decision domain.MembershipDecision `json:"decision"`
	}
	if err := readJSON(request, &input); err != nil {
		writeDecodeError(writer, err)
		return
	}
	event, err := server.store.DecideEventRequest(
		request.Context(), request.PathValue("id"), viewerID(request), request.PathValue("memberId"), input.Decision,
	)
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusOK, visibleEvent(event, viewerID(request)))
}

func (server *api) addMessage(writer http.ResponseWriter, request *http.Request) {
	var input struct {
		Body string `json:"body"`
	}
	if err := readJSON(request, &input); err != nil {
		writeDecodeError(writer, err)
		return
	}
	message, err := server.store.AddMessage(request.Context(), request.PathValue("id"), viewerID(request), input.Body)
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusCreated, message)
}

func (server *api) getProfile(writer http.ResponseWriter, request *http.Request) {
	profile, err := server.store.GetProfile(request.Context(), viewerID(request))
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusOK, profile)
}

func (server *api) updateProfile(writer http.ResponseWriter, request *http.Request) {
	var profile domain.Profile
	if err := readJSON(request, &profile); err != nil {
		writeDecodeError(writer, err)
		return
	}
	updated, err := server.store.UpdateProfile(request.Context(), viewerID(request), profile)
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusOK, updated)
}

func (server *api) getPreferences(writer http.ResponseWriter, request *http.Request) {
	preferences, err := server.store.GetPreferences(request.Context(), viewerID(request))
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusOK, preferences)
}

func (server *api) updatePreferences(writer http.ResponseWriter, request *http.Request) {
	var preferences domain.Preferences
	if err := readJSON(request, &preferences); err != nil {
		writeDecodeError(writer, err)
		return
	}
	updated, err := server.store.UpdatePreferences(request.Context(), viewerID(request), preferences)
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusOK, updated)
}

func writeValidationError(writer http.ResponseWriter) {
	writeJSON(writer, http.StatusUnprocessableEntity, map[string]string{
		"code": "validation_failed", "message": "Check the highlighted details and try again.",
	})
}

func writeDecodeError(writer http.ResponseWriter, err error) {
	var maxBytesError *http.MaxBytesError
	if errors.As(err, &maxBytesError) {
		writeBodyTooLarge(writer)
		return
	}
	writeValidationError(writer)
}

func writeBodyTooLarge(writer http.ResponseWriter) {
	writeJSON(writer, http.StatusRequestEntityTooLarge, map[string]string{
		"code": "body_too_large", "message": "The request is too large.",
	})
}

func readJSON(request *http.Request, value any) error {
	decoder := json.NewDecoder(request.Body)
	decoder.DisallowUnknownFields()
	return decoder.Decode(value)
}
