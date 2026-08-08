package httpapi_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/luke/pickup-games/services/api/internal/httpapi"
	"github.com/luke/pickup-games/services/api/internal/store"
)

type eventResponse struct {
	ID              string `json:"id"`
	ExactAddress    string `json:"exactAddress"`
	ConfirmedCount  int    `json:"confirmedCount"`
	MembershipState string `json:"membershipState"`
	Status          string `json:"status"`
	Host            struct {
		ID string `json:"id"`
	} `json:"host"`
}

type errorResponse struct {
	Code string `json:"code"`
}

type eventsResponse struct {
	Events []eventResponse `json:"events"`
}

type messagesResponse struct {
	Messages []struct {
		AuthorID string `json:"authorId"`
		Body     string `json:"body"`
	} `json:"messages"`
}

type blocksResponse struct {
	Blocks []struct {
		BlockedUserID string `json:"blockedUserId"`
		DisplayName   string `json:"displayName"`
	} `json:"blocks"`
}

type reportResponse struct {
	ID             string `json:"id"`
	ReportedUserID string `json:"reportedUserId"`
	Status         string `json:"status"`
}

type deletionRequestResponse struct {
	ID          string `json:"id"`
	Status      string `json:"status"`
	RequestedAt string `json:"requestedAt"`
}

type membershipResponse struct {
	UserID string `json:"userId"`
	State  string `json:"state"`
}

type membershipsResponse struct {
	Memberships []membershipResponse `json:"memberships"`
}

type profileResponse struct {
	DisplayName  string `json:"displayName"`
	Neighborhood string `json:"neighborhood"`
}

type preferencesResponse struct {
	RadiusKM       int  `json:"radiusKm"`
	PushReminders  bool `json:"pushReminders"`
	EmailSummaries bool `json:"emailSummaries"`
}

func newServer() http.Handler {
	memory := store.NewMemoryStore()
	return httpapi.NewRouter(memory, httpapi.RouterOptions{AllowDemoAuth: true})
}

func performRequest(t *testing.T, handler http.Handler, method, path, userID string, body any) *httptest.ResponseRecorder {
	t.Helper()
	headers := map[string]string{}
	if userID != "" {
		headers["X-Demo-User"] = userID
	}
	return performRequestWithHeaders(t, handler, method, path, headers, body)
}

func performRequestWithHeaders(t *testing.T, handler http.Handler, method, path string, headers map[string]string, body any) *httptest.ResponseRecorder {
	t.Helper()

	var requestBody bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&requestBody).Encode(body); err != nil {
			t.Fatalf("encode request: %v", err)
		}
	}

	request := httptest.NewRequest(method, path, &requestBody)
	request.Header.Set("Content-Type", "application/json")
	for name, value := range headers {
		request.Header.Set(name, value)
	}

	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, request)
	return recorder
}

func decodeJSON[T any](t *testing.T, recorder *httptest.ResponseRecorder) T {
	t.Helper()

	var value T
	if err := json.NewDecoder(recorder.Body).Decode(&value); err != nil {
		t.Fatalf("decode response: %v\nbody: %s", err, recorder.Body.String())
	}
	return value
}

func TestPublicEventHidesExactAddress(t *testing.T) {
	recorder := performRequest(t, newServer(), http.MethodGet, "/v1/events/wingspan", "dev-user", nil)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d: %s", recorder.Code, http.StatusOK, recorder.Body.String())
	}
	event := decodeJSON[eventResponse](t, recorder)
	if event.ExactAddress != "" {
		t.Fatalf("exactAddress = %q, want hidden", event.ExactAddress)
	}
}

func TestInstantJoinConfirmsAndConsumesSeat(t *testing.T) {
	handler := newServer()
	recorder := performRequest(t, handler, http.MethodPost, "/v1/events/wingspan/join", "dev-user", nil)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d: %s", recorder.Code, http.StatusOK, recorder.Body.String())
	}
	event := decodeJSON[eventResponse](t, recorder)
	if event.MembershipState != "confirmed" {
		t.Fatalf("membershipState = %q, want confirmed", event.MembershipState)
	}
	if event.ConfirmedCount != 4 {
		t.Fatalf("confirmedCount = %d, want 4", event.ConfirmedCount)
	}
	if event.ExactAddress != "600 Bloor St W" {
		t.Fatalf("exactAddress = %q, want confirmed-player address", event.ExactAddress)
	}
}

func TestApprovalJoinCreatesPendingRequest(t *testing.T) {
	recorder := performRequest(t, newServer(), http.MethodPost, "/v1/events/ark-nova/join", "dev-user", nil)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d: %s", recorder.Code, http.StatusOK, recorder.Body.String())
	}
	event := decodeJSON[eventResponse](t, recorder)
	if event.MembershipState != "pending" {
		t.Fatalf("membershipState = %q, want pending", event.MembershipState)
	}
	if event.ExactAddress != "" {
		t.Fatalf("exactAddress = %q, want hidden while pending", event.ExactAddress)
	}
}

func TestFullEventCreatesWaitlistMembership(t *testing.T) {
	recorder := performRequest(t, newServer(), http.MethodPost, "/v1/events/heat/join", "dev-user", nil)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d: %s", recorder.Code, http.StatusOK, recorder.Body.String())
	}
	event := decodeJSON[eventResponse](t, recorder)
	if event.MembershipState != "waitlisted" {
		t.Fatalf("membershipState = %q, want waitlisted", event.MembershipState)
	}
}

func TestChatRejectsUnconfirmedPlayer(t *testing.T) {
	recorder := performRequest(t, newServer(), http.MethodGet, "/v1/events/wingspan/messages", "dev-user", nil)

	if recorder.Code != http.StatusForbidden {
		t.Fatalf("status = %d, want %d: %s", recorder.Code, http.StatusForbidden, recorder.Body.String())
	}
	response := decodeJSON[errorResponse](t, recorder)
	if response.Code != "membership_required" {
		t.Fatalf("code = %q, want membership_required", response.Code)
	}
}

func TestListEventsHidesEveryExactAddress(t *testing.T) {
	recorder := performRequest(t, newServer(), http.MethodGet, "/v1/events", "dev-user", nil)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d: %s", recorder.Code, http.StatusOK, recorder.Body.String())
	}
	response := decodeJSON[eventsResponse](t, recorder)
	if len(response.Events) != 3 {
		t.Fatalf("event count = %d, want 3", len(response.Events))
	}
	for _, event := range response.Events {
		if event.ExactAddress != "" {
			t.Fatalf("event %s exposed exactAddress %q", event.ID, event.ExactAddress)
		}
	}
}

func TestCreateEventMakesViewerHostAndRevealsAddress(t *testing.T) {
	body := map[string]any{
		"game": "Cascadia", "title": "Cascadia after work", "description": "Quiet table; new players welcome.",
		"startsAt": "2026-08-05T18:30:00-04:00", "durationMinutes": 90,
		"neighborhood": "Leslieville", "venueName": "Boxcar Social", "exactAddress": "4 Boulton Ave",
		"capacity": 4, "admissionPolicy": "approval", "difficulty": "Easy to learn", "teachingLevel": "Rules taught",
	}
	recorder := performRequest(t, newServer(), http.MethodPost, "/v1/events", "dev-user", body)

	if recorder.Code != http.StatusCreated {
		t.Fatalf("status = %d, want %d: %s", recorder.Code, http.StatusCreated, recorder.Body.String())
	}
	event := decodeJSON[eventResponse](t, recorder)
	if event.ID == "" {
		t.Fatal("created event ID is empty")
	}
	if event.MembershipState != "confirmed" {
		t.Fatalf("membershipState = %q, want confirmed host", event.MembershipState)
	}
	if event.ExactAddress != "4 Boulton Ave" {
		t.Fatalf("exactAddress = %q, want host address", event.ExactAddress)
	}
}

func TestLeaveEventReleasesSeatAndHidesAddress(t *testing.T) {
	handler := newServer()
	performRequest(t, handler, http.MethodPost, "/v1/events/wingspan/join", "dev-user", nil)
	recorder := performRequest(t, handler, http.MethodPost, "/v1/events/wingspan/leave", "dev-user", nil)

	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want %d: %s", recorder.Code, http.StatusOK, recorder.Body.String())
	}
	event := decodeJSON[eventResponse](t, recorder)
	if event.MembershipState != "left" || event.ConfirmedCount != 3 {
		t.Fatalf("state/count = %q/%d, want left/3", event.MembershipState, event.ConfirmedCount)
	}
	if event.ExactAddress != "" {
		t.Fatalf("exactAddress = %q, want hidden after leaving", event.ExactAddress)
	}
}

func TestLeaveEventPromotesWaitlistMember(t *testing.T) {
	handler := newServer()
	performRequest(t, handler, http.MethodPost, "/v1/events/wingspan/join", "departing-player", nil)
	performRequest(t, handler, http.MethodPost, "/v1/events/wingspan/join", "seat-filler", nil)
	waitlistedRecorder := performRequest(t, handler, http.MethodPost, "/v1/events/wingspan/join", "waitlisted-player", nil)
	if waitlisted := decodeJSON[eventResponse](t, waitlistedRecorder); waitlisted.MembershipState != "waitlisted" {
		t.Fatalf("membershipState = %q, want waitlisted", waitlisted.MembershipState)
	}

	leftRecorder := performRequest(t, handler, http.MethodPost, "/v1/events/wingspan/leave", "departing-player", nil)
	left := decodeJSON[eventResponse](t, leftRecorder)
	if left.MembershipState != "left" || left.ConfirmedCount != 5 || left.ExactAddress != "" {
		t.Fatalf("left event = %#v, want hidden address and refilled capacity", left)
	}

	promotedRecorder := performRequest(t, handler, http.MethodGet, "/v1/events/wingspan", "waitlisted-player", nil)
	promoted := decodeJSON[eventResponse](t, promotedRecorder)
	if promoted.MembershipState != "confirmed" || promoted.ConfirmedCount != 5 || promoted.ExactAddress != "600 Bloor St W" {
		t.Fatalf("promoted event = %#v, want confirmed access", promoted)
	}
}

func TestConfirmedPlayerCanSendMessage(t *testing.T) {
	handler := newServer()
	performRequest(t, handler, http.MethodPost, "/v1/events/wingspan/join", "dev-user", nil)
	recorder := performRequest(t, handler, http.MethodPost, "/v1/events/wingspan/messages", "dev-user", map[string]string{
		"body": "I can bring the Oceania expansion.",
	})

	if recorder.Code != http.StatusCreated {
		t.Fatalf("status = %d, want %d: %s", recorder.Code, http.StatusCreated, recorder.Body.String())
	}
	listRecorder := performRequest(t, handler, http.MethodGet, "/v1/events/wingspan/messages", "dev-user", nil)
	response := decodeJSON[messagesResponse](t, listRecorder)
	if got := response.Messages[len(response.Messages)-1].Body; got != "I can bring the Oceania expansion." {
		t.Fatalf("latest message = %q", got)
	}
}

func TestProfileAndPreferencesCanBeUpdated(t *testing.T) {
	handler := newServer()
	profileRecorder := performRequest(t, handler, http.MethodPatch, "/v1/profile", "dev-user", map[string]string{
		"displayName": "Luke", "neighborhood": "Roncesvalles",
	})
	if profileRecorder.Code != http.StatusOK {
		t.Fatalf("profile status = %d: %s", profileRecorder.Code, profileRecorder.Body.String())
	}
	profile := decodeJSON[profileResponse](t, profileRecorder)
	if profile.DisplayName != "Luke" || profile.Neighborhood != "Roncesvalles" {
		t.Fatalf("profile = %#v", profile)
	}

	preferencesRecorder := performRequest(t, handler, http.MethodPatch, "/v1/preferences", "dev-user", map[string]any{
		"radiusKm": 8, "pushReminders": false, "emailSummaries": true,
	})
	if preferencesRecorder.Code != http.StatusOK {
		t.Fatalf("preferences status = %d: %s", preferencesRecorder.Code, preferencesRecorder.Body.String())
	}
	preferences := decodeJSON[preferencesResponse](t, preferencesRecorder)
	if preferences.RadiusKM != 8 || preferences.PushReminders || !preferences.EmailSummaries {
		t.Fatalf("preferences = %#v", preferences)
	}
}

func TestHostCanReviewAndApproveSeatRequest(t *testing.T) {
	handler := newServer()
	body := map[string]any{
		"game": "Cascadia", "title": "Host approval table", "description": "Approval workflow test.",
		"startsAt": "2026-08-05T18:30:00-04:00", "durationMinutes": 90,
		"neighborhood": "The Annex", "venueName": "Contract Cafe", "exactAddress": "22 Review Road",
		"capacity": 4, "admissionPolicy": "approval", "difficulty": "Easy to learn", "teachingLevel": "Rules taught",
	}
	createdRecorder := performRequest(t, handler, http.MethodPost, "/v1/events", "dev-user", body)
	created := decodeJSON[eventResponse](t, createdRecorder)

	joinRecorder := performRequest(t, handler, http.MethodPost, "/v1/events/"+created.ID+"/join", "requesting-player", nil)
	joined := decodeJSON[eventResponse](t, joinRecorder)
	if joined.MembershipState != "pending" {
		t.Fatalf("membershipState = %q, want pending", joined.MembershipState)
	}

	unauthorized := performRequest(t, handler, http.MethodGet, "/v1/events/"+created.ID+"/memberships", "unrelated-player", nil)
	if unauthorized.Code != http.StatusForbidden {
		t.Fatalf("unrelated membership status = %d, want %d", unauthorized.Code, http.StatusForbidden)
	}

	listRecorder := performRequest(t, handler, http.MethodGet, "/v1/events/"+created.ID+"/memberships", "dev-user", nil)
	if listRecorder.Code != http.StatusOK {
		t.Fatalf("list status = %d, want %d: %s", listRecorder.Code, http.StatusOK, listRecorder.Body.String())
	}
	memberships := decodeJSON[membershipsResponse](t, listRecorder)
	foundPending := false
	for _, membership := range memberships.Memberships {
		if membership.UserID == "requesting-player" && membership.State == "pending" {
			foundPending = true
		}
	}
	if !foundPending {
		t.Fatalf("memberships = %#v, want requesting-player pending", memberships.Memberships)
	}

	decisionRecorder := performRequest(t, handler, http.MethodPost, "/v1/events/"+created.ID+"/requests/requesting-player/decision", "dev-user", map[string]string{
		"decision": "approve",
	})
	if decisionRecorder.Code != http.StatusOK {
		t.Fatalf("decision status = %d, want %d: %s", decisionRecorder.Code, http.StatusOK, decisionRecorder.Body.String())
	}
	approvedEvent := decodeJSON[eventResponse](t, decisionRecorder)
	if approvedEvent.ConfirmedCount != 2 {
		t.Fatalf("confirmedCount = %d, want 2", approvedEvent.ConfirmedCount)
	}

	memberRecorder := performRequest(t, handler, http.MethodGet, "/v1/events/"+created.ID, "requesting-player", nil)
	memberEvent := decodeJSON[eventResponse](t, memberRecorder)
	if memberEvent.MembershipState != "confirmed" || memberEvent.ExactAddress != "22 Review Road" {
		t.Fatalf("approved event = %#v, want confirmed with address", memberEvent)
	}
}

func TestOnlyHostCanCancelEvent(t *testing.T) {
	handler := newServer()
	body := map[string]any{
		"game": "Azul", "title": "Cancellation contract", "description": "Host cancellation test.",
		"startsAt": "2026-08-06T18:30:00-04:00", "durationMinutes": 75,
		"neighborhood": "Little Italy", "venueName": "Contract Cafe", "exactAddress": "44 Cancel Court",
		"capacity": 4, "admissionPolicy": "instant", "difficulty": "Easy to learn", "teachingLevel": "Rules taught",
	}
	createdRecorder := performRequest(t, handler, http.MethodPost, "/v1/events", "dev-user", body)
	created := decodeJSON[eventResponse](t, createdRecorder)

	unauthorized := performRequest(t, handler, http.MethodPost, "/v1/events/"+created.ID+"/cancel", "unrelated-player", nil)
	if unauthorized.Code != http.StatusForbidden {
		t.Fatalf("unrelated cancel status = %d, want %d", unauthorized.Code, http.StatusForbidden)
	}

	cancelRecorder := performRequest(t, handler, http.MethodPost, "/v1/events/"+created.ID+"/cancel", "dev-user", nil)
	if cancelRecorder.Code != http.StatusOK {
		t.Fatalf("cancel status = %d, want %d: %s", cancelRecorder.Code, http.StatusOK, cancelRecorder.Body.String())
	}
	cancelled := decodeJSON[eventResponse](t, cancelRecorder)
	if cancelled.Status != "cancelled" {
		t.Fatalf("event status = %q, want cancelled", cancelled.Status)
	}

	joinRecorder := performRequest(t, handler, http.MethodPost, "/v1/events/"+created.ID+"/join", "late-player", nil)
	if joinRecorder.Code != http.StatusUnprocessableEntity {
		t.Fatalf("cancelled join status = %d, want %d", joinRecorder.Code, http.StatusUnprocessableEntity)
	}
}

func TestBlocksRemovePlayersFromDiscoveryAndChat(t *testing.T) {
	handler := newServer()
	performRequest(t, handler, http.MethodPost, "/v1/events/wingspan/join", "dev-user", nil)
	messageRecorder := performRequest(t, handler, http.MethodPost, "/v1/events/wingspan/messages", "jordan", map[string]string{
		"body": "This message should disappear after a block.",
	})
	if messageRecorder.Code != http.StatusCreated {
		t.Fatalf("message status = %d: %s", messageRecorder.Code, messageRecorder.Body.String())
	}

	for _, targetID := range []string{"jordan", "maya"} {
		recorder := performRequest(t, handler, http.MethodPost, "/v1/safety/blocks/"+targetID, "dev-user", nil)
		if recorder.Code != http.StatusCreated {
			t.Fatalf("block %s status = %d: %s", targetID, recorder.Code, recorder.Body.String())
		}
	}

	chatRecorder := performRequest(t, handler, http.MethodGet, "/v1/events/wingspan/messages", "dev-user", nil)
	if chatRecorder.Code != http.StatusNotFound {
		t.Fatalf("blocked-host chat status = %d, want %d", chatRecorder.Code, http.StatusNotFound)
	}

	eventsRecorder := performRequest(t, handler, http.MethodGet, "/v1/events", "dev-user", nil)
	events := decodeJSON[eventsResponse](t, eventsRecorder)
	for _, event := range events.Events {
		if event.Host.ID == "maya" {
			t.Fatal("blocked host remained in discovery")
		}
	}

	detailRecorder := performRequest(t, handler, http.MethodGet, "/v1/events/wingspan", "dev-user", nil)
	if detailRecorder.Code != http.StatusNotFound {
		t.Fatalf("blocked-host detail status = %d, want %d", detailRecorder.Code, http.StatusNotFound)
	}

	blocksRecorder := performRequest(t, handler, http.MethodGet, "/v1/safety/blocks", "dev-user", nil)
	blocks := decodeJSON[blocksResponse](t, blocksRecorder)
	if len(blocks.Blocks) != 2 {
		t.Fatalf("blocks = %#v, want 2", blocks.Blocks)
	}

	unblockRecorder := performRequest(t, handler, http.MethodDelete, "/v1/safety/blocks/maya", "dev-user", nil)
	if unblockRecorder.Code != http.StatusNoContent {
		t.Fatalf("unblock status = %d, want %d: %s", unblockRecorder.Code, http.StatusNoContent, unblockRecorder.Body.String())
	}
	stillBlocked := performRequest(t, handler, http.MethodGet, "/v1/events/wingspan", "dev-user", nil)
	if stillBlocked.Code != http.StatusNotFound {
		t.Fatalf("attendee-blocked detail status = %d, want %d", stillBlocked.Code, http.StatusNotFound)
	}
	unblockRecorder = performRequest(t, handler, http.MethodDelete, "/v1/safety/blocks/jordan", "dev-user", nil)
	if unblockRecorder.Code != http.StatusNoContent {
		t.Fatalf("unblock attendee status = %d, want %d: %s", unblockRecorder.Code, http.StatusNoContent, unblockRecorder.Body.String())
	}
	restored := performRequest(t, handler, http.MethodGet, "/v1/events/wingspan", "dev-user", nil)
	if restored.Code != http.StatusOK {
		t.Fatalf("restored detail status = %d: %s", restored.Code, restored.Body.String())
	}
	restoredMessages := decodeJSON[messagesResponse](t, performRequest(t, handler, http.MethodGet, "/v1/events/wingspan/messages", "dev-user", nil))
	foundJordan := false
	for _, message := range restoredMessages.Messages {
		if message.AuthorID == "jordan" {
			foundJordan = true
		}
	}
	if !foundJordan {
		t.Fatal("unblocked participant message was not restored")
	}
}

func TestSafetyActionsRejectSelfTargetAndCreatePrivateReport(t *testing.T) {
	handler := newServer()
	for _, request := range []struct {
		method string
		path   string
		body   any
	}{
		{method: http.MethodPost, path: "/v1/safety/blocks/dev-user"},
		{method: http.MethodPost, path: "/v1/safety/reports", body: map[string]string{
			"reportedUserId": "dev-user", "category": "other", "details": "Self target",
		}},
	} {
		recorder := performRequest(t, handler, request.method, request.path, "dev-user", request.body)
		if recorder.Code != http.StatusUnprocessableEntity {
			t.Fatalf("%s status = %d, want %d: %s", request.path, recorder.Code, http.StatusUnprocessableEntity, recorder.Body.String())
		}
		if response := decodeJSON[errorResponse](t, recorder); response.Code != "self_target" {
			t.Fatalf("%s code = %q, want self_target", request.path, response.Code)
		}
	}

	recorder := performRequest(t, handler, http.MethodPost, "/v1/safety/reports", "dev-user", map[string]string{
		"reportedUserId": "maya", "eventId": "wingspan", "category": "harassment",
		"details": "Repeated hostile comments during the game.",
	})
	if recorder.Code != http.StatusCreated {
		t.Fatalf("report status = %d: %s", recorder.Code, recorder.Body.String())
	}
	report := decodeJSON[reportResponse](t, recorder)
	if report.ID == "" || report.ReportedUserID != "maya" || report.Status != "open" {
		t.Fatalf("report = %#v", report)
	}
}

func TestAccountDeletionRequestIsAuditableAndIdempotent(t *testing.T) {
	handler := newServer()
	missing := performRequest(t, handler, http.MethodGet, "/v1/account/deletion-request", "dev-user", nil)
	if missing.Code != http.StatusOK {
		t.Fatalf("missing status = %d, want %d", missing.Code, http.StatusOK)
	}
	if response := decodeJSON[*deletionRequestResponse](t, missing); response != nil {
		t.Fatalf("missing deletion request = %#v, want null", response)
	}

	firstRecorder := performRequest(t, handler, http.MethodPost, "/v1/account/deletion-request", "dev-user", nil)
	if firstRecorder.Code != http.StatusAccepted {
		t.Fatalf("request status = %d: %s", firstRecorder.Code, firstRecorder.Body.String())
	}
	first := decodeJSON[deletionRequestResponse](t, firstRecorder)
	if first.ID == "" || first.Status != "pending" || first.RequestedAt == "" {
		t.Fatalf("deletion request = %#v", first)
	}

	second := decodeJSON[deletionRequestResponse](t, performRequest(t, handler, http.MethodPost, "/v1/account/deletion-request", "dev-user", nil))
	current := decodeJSON[deletionRequestResponse](t, performRequest(t, handler, http.MethodGet, "/v1/account/deletion-request", "dev-user", nil))
	if second != first || current != first {
		t.Fatalf("deletion records differ: first=%#v second=%#v current=%#v", first, second, current)
	}
}
