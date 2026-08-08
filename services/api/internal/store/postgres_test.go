package store

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"
	"time"
	"unicode"

	"github.com/luke/pickup-games/services/api/internal/domain"
)

func TestMemoryStoreContract(t *testing.T) {
	runStoreContract(t, NewMemoryStore(), "memory-contract")
}

func TestPostgresStoreContract(t *testing.T) {
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set TEST_DATABASE_URL to run the live PostgreSQL Store contract")
	}

	ctx := context.Background()
	postgresStore, err := NewPostgresStore(ctx, databaseURL)
	if err != nil {
		t.Fatalf("NewPostgresStore(): %v", err)
	}
	defer postgresStore.Close()

	namespace := fmt.Sprintf("postgres-contract-%d", time.Now().UnixNano())
	defer cleanupPostgresContract(ctx, postgresStore, namespace)
	runStoreContract(t, postgresStore, namespace)
}

func TestPostgresStoreConcurrentJoinDoesNotOverbook(t *testing.T) {
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set TEST_DATABASE_URL to run the live PostgreSQL concurrency contract")
	}

	ctx := context.Background()
	postgresStore, err := NewPostgresStore(ctx, databaseURL)
	if err != nil {
		t.Fatalf("NewPostgresStore(): %v", err)
	}
	defer postgresStore.Close()

	namespace := fmt.Sprintf("postgres-capacity-%d", time.Now().UnixNano())
	defer cleanupPostgresContract(ctx, postgresStore, namespace)
	event, err := postgresStore.CreateEvent(ctx, namespace+"-host", contractEventInput(
		"Concurrent capacity contract", domain.AdmissionInstant, 2, "33 Locked Lane",
	))
	if err != nil {
		t.Fatalf("CreateEvent(): %v", err)
	}

	type joinResult struct {
		event domain.GameEvent
		err   error
	}
	results := make(chan joinResult, 2)
	for _, userID := range []string{namespace + "-one", namespace + "-two"} {
		go func() {
			joined, joinErr := postgresStore.JoinEvent(ctx, event.ID, userID)
			results <- joinResult{event: joined, err: joinErr}
		}()
	}

	states := map[domain.MembershipState]int{}
	for range 2 {
		result := <-results
		if result.err != nil {
			t.Fatalf("JoinEvent(): %v", result.err)
		}
		states[result.event.MembershipState]++
	}
	if states[domain.MembershipConfirmed] != 1 || states[domain.MembershipWaitlisted] != 1 {
		t.Fatalf("concurrent states = %#v, want one confirmed and one waitlisted", states)
	}

	finalEvent, err := postgresStore.GetEvent(ctx, event.ID, namespace+"-host")
	if err != nil || finalEvent.ConfirmedCount != 2 {
		t.Fatalf("final event = %#v, %v; want confirmedCount 2", finalEvent, err)
	}
}

func TestPostgresStoreClientRolesCannotReadProductData(t *testing.T) {
	databaseURL := os.Getenv("TEST_DATABASE_URL")
	if databaseURL == "" {
		t.Skip("set TEST_DATABASE_URL to run the live PostgreSQL client privilege contract")
	}

	ctx := context.Background()
	postgresStore, err := NewPostgresStore(ctx, databaseURL)
	if err != nil {
		t.Fatalf("NewPostgresStore(): %v", err)
	}
	defer postgresStore.Close()

	for _, role := range []string{"anon", "authenticated"} {
		for _, relation := range []string{
			"public.profiles", "public.events", "public.public_events",
			"public.event_private_details", "public.memberships", "public.messages",
			"public.attendance", "public.blocks", "public.preferences",
			"public.account_deletion_requests", "public.feedback", "public.reports",
		} {
			var allowed bool
			if err := postgresStore.pool.QueryRow(ctx, `select has_table_privilege($1, $2, 'SELECT')`, role, relation).Scan(&allowed); err != nil {
				t.Fatalf("check %s SELECT on %s: %v", role, relation, err)
			}
			if allowed {
				t.Errorf("%s unexpectedly has SELECT on %s", role, relation)
			}
		}
		for _, function := range []string{"public.can_discover_event(uuid)", "public.can_access_event(uuid)"} {
			var allowed bool
			if err := postgresStore.pool.QueryRow(ctx, `select has_function_privilege($1, $2, 'EXECUTE')`, role, function).Scan(&allowed); err != nil {
				t.Fatalf("check %s EXECUTE on %s: %v", role, function, err)
			}
			if allowed {
				t.Errorf("%s unexpectedly has EXECUTE on %s", role, function)
			}
		}
	}
}

func cleanupPostgresContract(ctx context.Context, postgresStore *PostgresStore, namespace string) {
	_, _ = postgresStore.pool.Exec(ctx, "delete from public.events where host_id like $1", namespace+"%")
	_, _ = postgresStore.pool.Exec(ctx, "delete from public.profiles where id like $1", namespace+"%")
}

func runStoreContract(t *testing.T, dataStore Store, namespace string) {
	t.Helper()
	ctx := context.Background()
	hostID := namespace + "-host"
	memberID := namespace + "-member"
	waitlistedID := namespace + "-waitlisted"
	secondWaitlistedID := namespace + "-waitlisted-second"
	pendingID := namespace + "-pending"

	profile, err := dataStore.GetProfile(ctx, hostID)
	if err != nil || profile.ID != hostID {
		t.Fatalf("GetProfile() = %#v, %v", profile, err)
	}
	profile, err = dataStore.UpdateProfile(ctx, hostID, domain.Profile{
		DisplayName:  "Contract Host",
		Neighborhood: "The Annex",
		Bio:          "Hosts focused table tests.",
	})
	if err != nil || profile.DisplayName != "Contract Host" || profile.Neighborhood != "The Annex" {
		t.Fatalf("UpdateProfile() = %#v, %v", profile, err)
	}

	preferences, err := dataStore.UpdatePreferences(ctx, hostID, domain.Preferences{
		RadiusKM: 8, PushReminders: false, EmailSummaries: true,
	})
	if err != nil || preferences.RadiusKM != 8 || preferences.PushReminders || !preferences.EmailSummaries || preferences.ReminderMinutes != 60 {
		t.Fatalf("UpdatePreferences() = %#v, %v", preferences, err)
	}

	instant, err := dataStore.CreateEvent(ctx, hostID, contractEventInput("Instant contract game", domain.AdmissionInstant, 2, "11 Privacy Lane"))
	if err != nil {
		t.Fatalf("CreateEvent(instant): %v", err)
	}
	if instant.MembershipState != domain.MembershipConfirmed || instant.ConfirmedCount != 1 || instant.ExactAddress != "11 Privacy Lane" {
		t.Fatalf("host event = %#v", instant)
	}
	if instant.Host.Name != "Contract Host" {
		t.Fatalf("host name = %q, want Contract Host", instant.Host.Name)
	}

	publicEvent, err := dataStore.GetEvent(ctx, instant.ID, memberID)
	if err != nil {
		t.Fatalf("GetEvent(public): %v", err)
	}
	if publicEvent.ExactAddress != "" || publicEvent.MembershipState != domain.MembershipNone {
		t.Fatalf("public event exposed protected state: %#v", publicEvent)
	}
	listed, err := dataStore.ListEvents(ctx, memberID)
	if err != nil {
		t.Fatalf("ListEvents(public): %v", err)
	}
	for _, event := range listed {
		if event.ID == instant.ID && event.ExactAddress != "" {
			t.Fatalf("ListEvents exposed exact address %q", event.ExactAddress)
		}
	}

	if _, err := dataStore.ListMessages(ctx, instant.ID, memberID); !errors.Is(err, ErrForbidden) {
		t.Fatalf("ListMessages(non-member) error = %v, want ErrForbidden", err)
	}
	if _, err := dataStore.AddMessage(ctx, instant.ID, memberID, "not allowed"); !errors.Is(err, ErrForbidden) {
		t.Fatalf("AddMessage(non-member) error = %v, want ErrForbidden", err)
	}

	joined, err := dataStore.JoinEvent(ctx, instant.ID, memberID)
	if err != nil {
		t.Fatalf("JoinEvent(instant): %v", err)
	}
	if joined.MembershipState != domain.MembershipConfirmed || joined.ConfirmedCount != 2 || joined.ExactAddress != "11 Privacy Lane" {
		t.Fatalf("confirmed join = %#v", joined)
	}
	joinedAgain, err := dataStore.JoinEvent(ctx, instant.ID, memberID)
	if err != nil || joinedAgain.ConfirmedCount != 2 {
		t.Fatalf("idempotent JoinEvent() = %#v, %v", joinedAgain, err)
	}

	message, err := dataStore.AddMessage(ctx, instant.ID, memberID, "  Contract message  ")
	if err != nil || message.Body != "Contract message" || message.AuthorID != memberID {
		t.Fatalf("AddMessage(confirmed) = %#v, %v", message, err)
	}
	messages, err := dataStore.ListMessages(ctx, instant.ID, hostID)
	if err != nil || len(messages) != 1 || messages[0].Body != "Contract message" {
		t.Fatalf("ListMessages(host) = %#v, %v", messages, err)
	}

	waitlisted, err := dataStore.JoinEvent(ctx, instant.ID, waitlistedID)
	if err != nil || waitlisted.MembershipState != domain.MembershipWaitlisted || waitlisted.ExactAddress != "" {
		t.Fatalf("JoinEvent(full) = %#v, %v", waitlisted, err)
	}
	secondWaitlisted, err := dataStore.JoinEvent(ctx, instant.ID, secondWaitlistedID)
	if err != nil || secondWaitlisted.MembershipState != domain.MembershipWaitlisted {
		t.Fatalf("JoinEvent(second waitlisted) = %#v, %v", secondWaitlisted, err)
	}

	left, err := dataStore.LeaveEvent(ctx, instant.ID, memberID)
	if err != nil || left.MembershipState != domain.MembershipLeft || left.ConfirmedCount != 2 || left.ExactAddress != "" {
		t.Fatalf("LeaveEvent() = %#v, %v", left, err)
	}
	promoted, err := dataStore.GetEvent(ctx, instant.ID, waitlistedID)
	if err != nil || promoted.MembershipState != domain.MembershipConfirmed || promoted.ExactAddress != "11 Privacy Lane" {
		t.Fatalf("promoted waitlist member = %#v, %v", promoted, err)
	}
	stillWaitlisted, err := dataStore.GetEvent(ctx, instant.ID, secondWaitlistedID)
	if err != nil || stillWaitlisted.MembershipState != domain.MembershipWaitlisted || stillWaitlisted.ExactAddress != "" {
		t.Fatalf("second waitlist member = %#v, %v", stillWaitlisted, err)
	}
	if _, err := dataStore.ListMessages(ctx, instant.ID, memberID); !errors.Is(err, ErrForbidden) {
		t.Fatalf("ListMessages(left member) error = %v, want ErrForbidden", err)
	}
	if _, err := dataStore.LeaveEvent(ctx, instant.ID, hostID); !errors.Is(err, ErrForbidden) {
		t.Fatalf("LeaveEvent(host) error = %v, want ErrForbidden", err)
	}

	approval, err := dataStore.CreateEvent(ctx, hostID, contractEventInput("Approval contract game", domain.AdmissionApproval, 4, "22 Review Road"))
	if err != nil {
		t.Fatalf("CreateEvent(approval): %v", err)
	}
	pending, err := dataStore.JoinEvent(ctx, approval.ID, pendingID)
	if err != nil || pending.MembershipState != domain.MembershipPending || pending.ConfirmedCount != 1 || pending.ExactAddress != "" {
		t.Fatalf("JoinEvent(approval) = %#v, %v", pending, err)
	}
	if _, err := dataStore.ListEventMemberships(ctx, approval.ID, memberID); !errors.Is(err, ErrNotHost) {
		t.Fatalf("ListEventMemberships(non-host) error = %v, want ErrNotHost", err)
	}
	memberships, err := dataStore.ListEventMemberships(ctx, approval.ID, hostID)
	if err != nil {
		t.Fatalf("ListEventMemberships(host): %v", err)
	}
	foundPending := false
	for _, membership := range memberships {
		if membership.UserID == pendingID && membership.State == domain.MembershipPending {
			foundPending = true
		}
	}
	if !foundPending {
		t.Fatalf("memberships = %#v, want pending member", memberships)
	}
	approved, err := dataStore.DecideEventRequest(ctx, approval.ID, hostID, pendingID, domain.DecisionApprove)
	if err != nil || approved.ConfirmedCount != 2 {
		t.Fatalf("DecideEventRequest(approve) = %#v, %v", approved, err)
	}
	approvedForMember, err := dataStore.GetEvent(ctx, approval.ID, pendingID)
	if err != nil || approvedForMember.MembershipState != domain.MembershipConfirmed || approvedForMember.ExactAddress != "22 Review Road" {
		t.Fatalf("approved member event = %#v, %v", approvedForMember, err)
	}

	declinedID := namespace + "-declined"
	if _, err := dataStore.JoinEvent(ctx, approval.ID, declinedID); err != nil {
		t.Fatalf("JoinEvent(second approval): %v", err)
	}
	if _, err := dataStore.DecideEventRequest(ctx, approval.ID, hostID, declinedID, domain.DecisionDecline); err != nil {
		t.Fatalf("DecideEventRequest(decline): %v", err)
	}
	declinedForMember, err := dataStore.GetEvent(ctx, approval.ID, declinedID)
	if err != nil || declinedForMember.MembershipState != domain.MembershipDeclined || declinedForMember.ExactAddress != "" {
		t.Fatalf("declined member event = %#v, %v", declinedForMember, err)
	}

	promotionEvent, err := dataStore.CreateEvent(ctx, hostID, contractEventInput("Eligible promotion contract game", domain.AdmissionInstant, 2, "33 Queue Street"))
	if err != nil {
		t.Fatalf("CreateEvent(eligible promotion): %v", err)
	}
	departingID := namespace + "-promotion-departing"
	blockedWaitlistedID := namespace + "-promotion-blocked"
	eligibleWaitlistedID := namespace + "-promotion-eligible"
	if _, err := dataStore.JoinEvent(ctx, promotionEvent.ID, departingID); err != nil {
		t.Fatalf("JoinEvent(promotion departing member): %v", err)
	}
	if _, err := dataStore.JoinEvent(ctx, promotionEvent.ID, blockedWaitlistedID); err != nil {
		t.Fatalf("JoinEvent(blocked waitlist member): %v", err)
	}
	if _, err := dataStore.JoinEvent(ctx, promotionEvent.ID, eligibleWaitlistedID); err != nil {
		t.Fatalf("JoinEvent(eligible waitlist member): %v", err)
	}
	if _, err := dataStore.BlockUser(ctx, blockedWaitlistedID, hostID); err != nil {
		t.Fatalf("BlockUser(waitlist member, host): %v", err)
	}
	if _, err := dataStore.LeaveEvent(ctx, promotionEvent.ID, departingID); err != nil {
		t.Fatalf("LeaveEvent(promotion departing member): %v", err)
	}
	eligiblePromotion, err := dataStore.GetEvent(ctx, promotionEvent.ID, eligibleWaitlistedID)
	if err != nil || eligiblePromotion.MembershipState != domain.MembershipConfirmed || eligiblePromotion.ConfirmedCount != 2 || eligiblePromotion.ExactAddress != "33 Queue Street" {
		t.Fatalf("eligible promoted member = %#v, %v", eligiblePromotion, err)
	}
	promotionMemberships, err := dataStore.ListEventMemberships(ctx, promotionEvent.ID, hostID)
	if err != nil {
		t.Fatalf("ListEventMemberships(eligible promotion): %v", err)
	}
	foundBlockedWaitlisted := false
	for _, membership := range promotionMemberships {
		if membership.UserID == blockedWaitlistedID && membership.State == domain.MembershipWaitlisted {
			foundBlockedWaitlisted = true
		}
	}
	if !foundBlockedWaitlisted {
		t.Fatalf("promotion memberships = %#v, want blocked member still waitlisted", promotionMemberships)
	}

	blockedPairEvent, err := dataStore.CreateEvent(ctx, hostID, contractEventInput("Blocked pair contract game", domain.AdmissionInstant, 3, "44 Safety Street"))
	if err != nil {
		t.Fatalf("CreateEvent(blocked pair): %v", err)
	}
	blockingMemberID := namespace + "-blocking-member"
	blockedMemberID := namespace + "-blocked-member"
	if _, err := dataStore.JoinEvent(ctx, blockedPairEvent.ID, blockingMemberID); err != nil {
		t.Fatalf("JoinEvent(blocking member): %v", err)
	}
	if _, err := dataStore.GetProfile(ctx, blockedMemberID); err != nil {
		t.Fatalf("GetProfile(blocked member): %v", err)
	}
	if _, err := dataStore.BlockUser(ctx, blockingMemberID, blockedMemberID); err != nil {
		t.Fatalf("BlockUser(attendee pair): %v", err)
	}
	if _, err := dataStore.GetEvent(ctx, blockedPairEvent.ID, blockedMemberID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("GetEvent(blocked attendee pair) error = %v, want ErrNotFound", err)
	}
	blockedPairEvents, err := dataStore.ListEvents(ctx, blockedMemberID)
	if err != nil {
		t.Fatalf("ListEvents(blocked attendee pair): %v", err)
	}
	for _, event := range blockedPairEvents {
		if event.ID == blockedPairEvent.ID {
			t.Fatalf("ListEvents() exposed blocked attendee event %s", event.ID)
		}
	}
	if _, err := dataStore.JoinEvent(ctx, blockedPairEvent.ID, blockedMemberID); !errors.Is(err, ErrInteractionBlocked) {
		t.Fatalf("JoinEvent(blocked attendee pair) error = %v, want ErrInteractionBlocked", err)
	}
	if err := dataStore.UnblockUser(ctx, blockingMemberID, blockedMemberID); err != nil {
		t.Fatalf("UnblockUser(attendee pair): %v", err)
	}
	if _, err := dataStore.JoinEvent(ctx, blockedPairEvent.ID, blockedMemberID); err != nil {
		t.Fatalf("JoinEvent(after attendee unblock): %v", err)
	}
	if _, err := dataStore.AddMessage(ctx, blockedPairEvent.ID, blockedMemberID, "Hidden after block"); err != nil {
		t.Fatalf("AddMessage(before attendee block): %v", err)
	}
	if _, err := dataStore.BlockUser(ctx, blockingMemberID, blockedMemberID); err != nil {
		t.Fatalf("BlockUser(confirmed attendee pair): %v", err)
	}
	if _, err := dataStore.GetEvent(ctx, blockedPairEvent.ID, blockedMemberID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("GetEvent(blocked confirmed attendee) error = %v, want ErrNotFound", err)
	}
	if _, err := dataStore.ListMessages(ctx, blockedPairEvent.ID, blockedMemberID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("ListMessages(blocked confirmed attendee) error = %v, want ErrNotFound", err)
	}
	if _, err := dataStore.AddMessage(ctx, blockedPairEvent.ID, blockedMemberID, "not allowed"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("AddMessage(blocked confirmed attendee) error = %v, want ErrNotFound", err)
	}
	filteredAttendeeMessages, err := dataStore.ListMessages(ctx, blockedPairEvent.ID, hostID)
	if err != nil || len(filteredAttendeeMessages) != 1 || filteredAttendeeMessages[0].Body != "Hidden after block" {
		t.Fatalf("ListMessages(host after attendee block) = %#v, %v", filteredAttendeeMessages, err)
	}

	approvalBlockingID := namespace + "-approval-blocking"
	approvalBlockedID := namespace + "-approval-blocked"
	blockedApprovalEvent, err := dataStore.CreateEvent(ctx, hostID, contractEventInput("Blocked approval contract game", domain.AdmissionApproval, 3, "55 Approval Avenue"))
	if err != nil {
		t.Fatalf("CreateEvent(blocked approval): %v", err)
	}
	if _, err := dataStore.JoinEvent(ctx, blockedApprovalEvent.ID, approvalBlockingID); err != nil {
		t.Fatalf("JoinEvent(approval blocking member): %v", err)
	}
	if _, err := dataStore.DecideEventRequest(ctx, blockedApprovalEvent.ID, hostID, approvalBlockingID, domain.DecisionApprove); err != nil {
		t.Fatalf("DecideEventRequest(approval blocking member): %v", err)
	}
	if _, err := dataStore.JoinEvent(ctx, blockedApprovalEvent.ID, approvalBlockedID); err != nil {
		t.Fatalf("JoinEvent(approval blocked member): %v", err)
	}
	if _, err := dataStore.GetProfile(ctx, approvalBlockedID); err != nil {
		t.Fatalf("GetProfile(approval blocked member): %v", err)
	}
	if _, err := dataStore.BlockUser(ctx, approvalBlockingID, approvalBlockedID); err != nil {
		t.Fatalf("BlockUser(pending attendee pair): %v", err)
	}
	if _, err := dataStore.DecideEventRequest(ctx, blockedApprovalEvent.ID, hostID, approvalBlockedID, domain.DecisionApprove); !errors.Is(err, ErrInteractionBlocked) {
		t.Fatalf("DecideEventRequest(blocked attendee pair) error = %v, want ErrInteractionBlocked", err)
	}

	if _, err := dataStore.BlockUser(ctx, hostID, hostID); !errors.Is(err, ErrSelfTarget) {
		t.Fatalf("BlockUser(self) error = %v, want ErrSelfTarget", err)
	}
	block, err := dataStore.BlockUser(ctx, hostID, memberID)
	if err != nil || block.BlockedUserID != memberID || block.DisplayName == "" || block.CreatedAt.IsZero() {
		t.Fatalf("BlockUser() = %#v, %v", block, err)
	}
	repeatedBlock, err := dataStore.BlockUser(ctx, hostID, memberID)
	if err != nil || repeatedBlock != block {
		t.Fatalf("idempotent BlockUser() = %#v, %v; want %#v", repeatedBlock, err, block)
	}
	blocks, err := dataStore.ListBlocks(ctx, hostID)
	if err != nil || len(blocks) != 1 || blocks[0] != block {
		t.Fatalf("ListBlocks() = %#v, %v", blocks, err)
	}
	if _, err := dataStore.GetEvent(ctx, instant.ID, memberID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("GetEvent(blocked host) error = %v, want ErrNotFound", err)
	}
	blockedEvents, err := dataStore.ListEvents(ctx, memberID)
	if err != nil {
		t.Fatalf("ListEvents(blocked host): %v", err)
	}
	for _, event := range blockedEvents {
		if event.Host.ID == hostID {
			t.Fatalf("ListEvents() exposed blocked host event %s", event.ID)
		}
	}
	if _, err := dataStore.JoinEvent(ctx, instant.ID, memberID); !errors.Is(err, ErrInteractionBlocked) {
		t.Fatalf("JoinEvent(blocked host) error = %v, want ErrInteractionBlocked", err)
	}
	filteredMessages, err := dataStore.ListMessages(ctx, instant.ID, hostID)
	if err != nil || len(filteredMessages) != 1 || filteredMessages[0].Body != "Contract message" {
		t.Fatalf("ListMessages(blocked author) = %#v, %v", filteredMessages, err)
	}

	if _, err := dataStore.CreateConductReport(ctx, hostID, domain.ConductReportInput{
		ReportedUserID: hostID, Category: "other", Details: "Self target",
	}); !errors.Is(err, ErrSelfTarget) {
		t.Fatalf("CreateConductReport(self) error = %v, want ErrSelfTarget", err)
	}
	report, err := dataStore.CreateConductReport(ctx, hostID, domain.ConductReportInput{
		ReportedUserID: memberID, EventID: instant.ID, Category: "harassment", Details: "Contract report details",
	})
	if err != nil || report.ID == "" || report.Status != "open" || report.Details != "Contract report details" {
		t.Fatalf("CreateConductReport() = %#v, %v", report, err)
	}

	deletion, err := dataStore.RequestAccountDeletion(ctx, hostID)
	if err != nil || deletion.ID == "" || deletion.Status != "pending" || deletion.RequestedAt.IsZero() {
		t.Fatalf("RequestAccountDeletion() = %#v, %v", deletion, err)
	}
	repeatedDeletion, err := dataStore.RequestAccountDeletion(ctx, hostID)
	if err != nil || repeatedDeletion != deletion {
		t.Fatalf("idempotent RequestAccountDeletion() = %#v, %v; want %#v", repeatedDeletion, err, deletion)
	}
	currentDeletion, err := dataStore.GetAccountDeletionRequest(ctx, hostID)
	if err != nil || currentDeletion != deletion {
		t.Fatalf("GetAccountDeletionRequest() = %#v, %v; want %#v", currentDeletion, err, deletion)
	}

	if err := dataStore.UnblockUser(ctx, hostID, memberID); err != nil {
		t.Fatalf("UnblockUser(): %v", err)
	}
	if _, err := dataStore.GetEvent(ctx, instant.ID, memberID); err != nil {
		t.Fatalf("GetEvent(after unblock): %v", err)
	}
}

func contractEventInput(title string, policy domain.AdmissionPolicy, capacity int, address string) domain.CreateEventInput {
	return domain.CreateEventInput{
		Game: "Cascadia", Title: title, Description: "Store contract event",
		StartsAt:        time.Date(2026, time.August, 20, 18, 30, 0, 0, time.UTC),
		DurationMinutes: 90, Neighborhood: "The Annex", VenueName: "Contract Cafe",
		ExactAddress: address, Capacity: capacity, AdmissionPolicy: policy,
		Difficulty: "Easy to learn", TeachingLevel: "Rules taught",
	}
}

func TestInitialMigrationEnforcesPersistenceAndPrivacyContract(t *testing.T) {
	migration := readInitialMigration(t)
	tokens := sqlTokens(migration)

	requiredTables := []string{
		"account_deletion_requests",
		"attendance",
		"blocks",
		"event_private_details",
		"events",
		"feedback",
		"memberships",
		"messages",
		"preferences",
		"profiles",
		"reports",
	}
	createdTables := collectCreatedTables(tokens)
	for _, table := range requiredTables {
		if !slices.Contains(createdTables, table) {
			t.Errorf("migration does not create required table %q", table)
		}
		if !hasTokenSequence(tokens, "alter", "table", "public", ".", table, "enable", "row", "level", "security") {
			t.Errorf("migration does not enable RLS on %q", table)
		}
	}

	if tableDefinitionContains(tokens, "events", "exact_address") {
		t.Error("events must not store exact_address in the client-readable relation")
	}
	if !tableDefinitionContains(tokens, "event_private_details", "exact_address") {
		t.Error("event_private_details must store exact_address")
	}

	projection, ok := viewProjection(tokens, "public_events")
	if !ok {
		t.Fatal("migration does not create the public_events safe projection")
	}
	if slices.Contains(projection, "exact_address") || slices.Contains(projection, "event_private_details") {
		t.Error("public_events exposes protected exact-address data")
	}

	if hasClientWriteGrant(tokens) {
		t.Error("migration grants protected writes directly to anon or authenticated clients")
	}
	if hasClientSelectGrant(tokens) {
		t.Error("migration grants product-table reads directly to anon or authenticated clients")
	}
	for _, function := range []string{"can_discover_event", "can_access_event"} {
		if !hasTokenSequence(tokens, "revoke", "all", "on", "function", "public", ".", function, "(", "uuid", ")", "from", "public") {
			t.Errorf("migration must revoke default public execution of %s", function)
		}
		if !hasTokenSequence(tokens, "revoke", "all", "on", "function", "public", ".", function, "(", "uuid", ")", "from", "anon", ",", "authenticated") {
			t.Errorf("migration must revoke direct client execution of %s", function)
		}
	}
	if !hasTokenSequence(tokens, "create", "function", "public", ".", "can_discover_event") ||
		!hasTokenSequence(tokens, "public", ".", "can_discover_event", "(", "id", ")") {
		t.Error("event RLS must call the authenticated block-aware discovery function")
	}
	if !strings.Contains(migration, "join public.blocks block") || !strings.Contains(migration, "participant.state = 'confirmed'") {
		t.Error("event discovery function must enforce reciprocal confirmed-participant blocks")
	}
	for _, privateTable := range []string{"feedback", "reports"} {
		if hasPolicy(tokens, privateTable, "select") {
			t.Errorf("%s must remain private to the API service", privateTable)
		}
	}
}

func readInitialMigration(t *testing.T) string {
	t.Helper()
	_, currentFile, _, ok := runtime.Caller(0)
	if !ok {
		t.Fatal("resolve postgres_test.go location")
	}
	path := filepath.Join(filepath.Dir(currentFile), "..", "..", "..", "..", "supabase", "migrations", "202608020001_initial_schema.sql")
	contents, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read initial migration: %v", err)
	}
	return string(contents)
}

func sqlTokens(sql string) []string {
	tokens := make([]string, 0, len(sql)/6)
	for index := 0; index < len(sql); {
		switch {
		case unicode.IsSpace(rune(sql[index])):
			index++
		case strings.HasPrefix(sql[index:], "--"):
			if newline := strings.IndexByte(sql[index:], '\n'); newline >= 0 {
				index += newline + 1
			} else {
				index = len(sql)
			}
		case strings.HasPrefix(sql[index:], "/*"):
			if end := strings.Index(sql[index+2:], "*/"); end >= 0 {
				index += end + 4
			} else {
				index = len(sql)
			}
		case sql[index] == '\'':
			index = skipQuoted(sql, index, '\'')
			tokens = append(tokens, "<literal>")
		case sql[index] == '"':
			end := skipQuoted(sql, index, '"')
			tokens = append(tokens, strings.ToLower(strings.ReplaceAll(sql[index+1:end-1], "\"\"", "\"")))
			index = end
		case sql[index] == '$':
			if end := strings.IndexByte(sql[index+1:], '$'); end >= 0 {
				delimiter := sql[index : index+end+2]
				if closeAt := strings.Index(sql[index+len(delimiter):], delimiter); closeAt >= 0 {
					index += len(delimiter) + closeAt + len(delimiter)
					tokens = append(tokens, "<body>")
					continue
				}
			}
			index++
		default:
			if isSQLWord(sql[index]) {
				start := index
				for index < len(sql) && isSQLWord(sql[index]) {
					index++
				}
				tokens = append(tokens, strings.ToLower(sql[start:index]))
			} else {
				tokens = append(tokens, string(sql[index]))
				index++
			}
		}
	}
	return tokens
}

func skipQuoted(sql string, start int, quote byte) int {
	for index := start + 1; index < len(sql); index++ {
		if sql[index] != quote {
			continue
		}
		if index+1 < len(sql) && sql[index+1] == quote {
			index++
			continue
		}
		return index + 1
	}
	return len(sql)
}

func isSQLWord(character byte) bool {
	return character == '_' || character >= 'a' && character <= 'z' || character >= 'A' && character <= 'Z' || character >= '0' && character <= '9'
}

func collectCreatedTables(tokens []string) []string {
	tables := make([]string, 0)
	for index := 0; index+2 < len(tokens); index++ {
		if tokens[index] != "create" || tokens[index+1] != "table" {
			continue
		}
		nameIndex := index + 2
		if hasTokenSequence(tokens[nameIndex:], "if", "not", "exists") {
			nameIndex += 3
		}
		name, _ := readQualifiedName(tokens, nameIndex)
		tables = append(tables, name)
	}
	return tables
}

func readQualifiedName(tokens []string, index int) (string, int) {
	if index+2 < len(tokens) && tokens[index+1] == "." {
		return tokens[index+2], index + 3
	}
	if index < len(tokens) {
		return tokens[index], index + 1
	}
	return "", index
}

func tableDefinitionContains(tokens []string, table, token string) bool {
	for index := 0; index+2 < len(tokens); index++ {
		if tokens[index] != "create" || tokens[index+1] != "table" {
			continue
		}
		name, next := readQualifiedName(tokens, index+2)
		if name != table {
			continue
		}
		for next < len(tokens) && tokens[next] != "(" {
			next++
		}
		depth := 0
		for ; next < len(tokens); next++ {
			switch tokens[next] {
			case "(":
				depth++
			case ")":
				depth--
				if depth == 0 {
					return false
				}
			default:
				if depth > 0 && tokens[next] == token {
					return true
				}
			}
		}
	}
	return false
}

func viewProjection(tokens []string, view string) ([]string, bool) {
	for index := 0; index+2 < len(tokens); index++ {
		if tokens[index] != "create" || tokens[index+1] != "view" {
			continue
		}
		name, next := readQualifiedName(tokens, index+2)
		if name != view {
			continue
		}
		for next < len(tokens) && tokens[next] != "select" {
			next++
		}
		start := next + 1
		for next = start; next < len(tokens) && tokens[next] != "from"; next++ {
		}
		return tokens[start:next], true
	}
	return nil, false
}

func hasClientWriteGrant(tokens []string) bool {
	for index := 0; index < len(tokens); index++ {
		if tokens[index] != "grant" {
			continue
		}
		end := index
		for end < len(tokens) && tokens[end] != ";" {
			end++
		}
		statement := tokens[index:end]
		writes := slices.Contains(statement, "insert") || slices.Contains(statement, "update") || slices.Contains(statement, "delete") || slices.Contains(statement, "all")
		clients := slices.Contains(statement, "anon") || slices.Contains(statement, "authenticated")
		if writes && clients {
			return true
		}
	}
	return false
}

func hasClientSelectGrant(tokens []string) bool {
	for index := 0; index < len(tokens); index++ {
		if tokens[index] != "grant" {
			continue
		}
		end := index
		for end < len(tokens) && tokens[end] != ";" {
			end++
		}
		statement := tokens[index:end]
		if slices.Contains(statement, "select") && hasTokenSequence(statement, "on", "table") &&
			(slices.Contains(statement, "anon") || slices.Contains(statement, "authenticated")) {
			return true
		}
	}
	return false
}

func hasPolicy(tokens []string, table, operation string) bool {
	for index := 0; index < len(tokens); index++ {
		if tokens[index] != "policy" {
			continue
		}
		end := index
		for end < len(tokens) && tokens[end] != ";" {
			end++
		}
		statement := tokens[index:end]
		if hasTokenSequence(statement, "on", "public", ".", table) && hasTokenSequence(statement, "for", operation) {
			return true
		}
	}
	return false
}

func hasTokenSequence(tokens []string, sequence ...string) bool {
	for index := 0; index+len(sequence) <= len(tokens); index++ {
		if slices.Equal(tokens[index:index+len(sequence)], sequence) {
			return true
		}
	}
	return false
}
