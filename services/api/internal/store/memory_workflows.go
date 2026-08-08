package store

import (
	"context"
	"fmt"
	"slices"
	"sort"
	"strings"
	"time"

	"github.com/luke/pickup-games/services/api/internal/domain"
)

func (store *MemoryStore) ListEvents(_ context.Context, viewerID string) ([]domain.GameEvent, error) {
	store.mu.RLock()
	defer store.mu.RUnlock()

	events := make([]domain.GameEvent, 0, len(store.events))
	for eventID := range store.events {
		event, err := store.eventForViewer(eventID, viewerID)
		if err != nil {
			continue
		}
		events = append(events, event)
	}
	sort.Slice(events, func(left, right int) bool {
		return events[left].StartsAt.Before(events[right].StartsAt)
	})
	return events, nil
}

func (store *MemoryStore) CreateEvent(_ context.Context, userID string, input domain.CreateEventInput) (domain.GameEvent, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	if strings.TrimSpace(input.Game) == "" || input.Capacity < 2 || input.DurationMinutes < 30 || strings.TrimSpace(input.ExactAddress) == "" {
		return domain.GameEvent{}, ErrInvalid
	}
	profile := store.profileForUser(userID)
	eventID := fmt.Sprintf("event-%d", len(store.events)+1)
	event := domain.GameEvent{
		ID: eventID, Game: strings.TrimSpace(input.Game), Title: strings.TrimSpace(input.Title),
		Description: strings.TrimSpace(input.Description), ImageKey: "cascadia",
		Host: domain.HostSummary{
			ID: userID, Name: profile.DisplayName, GamesHosted: profile.GamesHosted,
			ReliabilityPercent: profile.ReliabilityPercent,
		},
		StartsAt: input.StartsAt, DurationMinutes: input.DurationMinutes,
		Neighborhood: strings.TrimSpace(input.Neighborhood), VenueName: strings.TrimSpace(input.VenueName),
		ExactAddress: strings.TrimSpace(input.ExactAddress), DistanceKM: 1.8,
		Capacity: input.Capacity, ConfirmedCount: 1, AdmissionPolicy: input.AdmissionPolicy,
		Difficulty: input.Difficulty, TeachingLevel: input.TeachingLevel, Status: "open",
		AttendeeIDs: []string{userID},
	}
	if event.Title == "" {
		event.Title = event.Game
	}
	store.events[eventID] = event
	store.memberships[eventID] = map[string]domain.MembershipState{userID: domain.MembershipConfirmed}
	store.waitlists[eventID] = []string{}
	store.messages[eventID] = []domain.Message{}
	return store.eventForViewer(eventID, userID)
}

func (store *MemoryStore) LeaveEvent(_ context.Context, eventID, userID string) (domain.GameEvent, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	event, exists := store.events[eventID]
	if !exists {
		return domain.GameEvent{}, ErrNotFound
	}
	if event.Host.ID == userID {
		return domain.GameEvent{}, ErrForbidden
	}
	wasConfirmed := store.memberships[eventID][userID] == domain.MembershipConfirmed
	store.memberships[eventID][userID] = domain.MembershipLeft
	store.waitlists[eventID] = slices.DeleteFunc(store.waitlists[eventID], func(waitlistedID string) bool {
		return waitlistedID == userID
	})
	if wasConfirmed {
		event.ConfirmedCount--
		event.AttendeeIDs = slices.DeleteFunc(event.AttendeeIDs, func(attendeeID string) bool {
			return attendeeID == userID
		})
		store.events[eventID] = event
		if event.Status == "open" {
			store.promoteWaitlistedMember(eventID)
		}
	}
	return store.eventForViewer(eventID, userID)
}

func (store *MemoryStore) promoteWaitlistedMember(eventID string) {
	for index, userID := range store.waitlists[eventID] {
		if store.memberships[eventID][userID] != domain.MembershipWaitlisted || store.eventHasBlockedParticipant(eventID, userID) {
			continue
		}
		event := store.events[eventID]
		store.memberships[eventID][userID] = domain.MembershipConfirmed
		store.waitlists[eventID] = slices.Delete(store.waitlists[eventID], index, index+1)
		event.ConfirmedCount++
		event.AttendeeIDs = append(event.AttendeeIDs, userID)
		store.events[eventID] = event
		return
	}
}

func (store *MemoryStore) CancelEvent(_ context.Context, eventID, userID string) (domain.GameEvent, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	event, exists := store.events[eventID]
	if !exists {
		return domain.GameEvent{}, ErrNotFound
	}
	if event.Host.ID != userID {
		return domain.GameEvent{}, ErrNotHost
	}
	if event.Status == "completed" {
		return domain.GameEvent{}, ErrInvalid
	}
	event.Status = "cancelled"
	store.events[eventID] = event
	return store.eventForViewer(eventID, userID)
}

func (store *MemoryStore) ListEventMemberships(_ context.Context, eventID, userID string) ([]domain.EventMembership, error) {
	store.mu.RLock()
	defer store.mu.RUnlock()

	event, exists := store.events[eventID]
	if !exists {
		return nil, ErrNotFound
	}
	if event.Host.ID != userID {
		return nil, ErrNotHost
	}

	memberships := make([]domain.EventMembership, 0, len(store.memberships[eventID]))
	for memberID, state := range store.memberships[eventID] {
		profile, exists := store.profiles[memberID]
		if !exists {
			profile = domain.Profile{ID: memberID, DisplayName: "Toronto player", ReliabilityPercent: 100}
		}
		memberships = append(memberships, domain.EventMembership{
			UserID: memberID, DisplayName: profile.DisplayName, State: state,
			ReliabilityPercent: profile.ReliabilityPercent,
		})
	}
	sort.Slice(memberships, func(left, right int) bool {
		if memberships[left].State != memberships[right].State {
			return memberships[left].State < memberships[right].State
		}
		return memberships[left].DisplayName < memberships[right].DisplayName
	})
	return memberships, nil
}

func (store *MemoryStore) DecideEventRequest(_ context.Context, eventID, userID, memberID string, decision domain.MembershipDecision) (domain.GameEvent, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	event, exists := store.events[eventID]
	if !exists {
		return domain.GameEvent{}, ErrNotFound
	}
	if event.Host.ID != userID {
		return domain.GameEvent{}, ErrNotHost
	}
	if event.Status != "open" {
		return domain.GameEvent{}, ErrInvalid
	}
	if store.memberships[eventID][memberID] != domain.MembershipPending {
		return domain.GameEvent{}, ErrInvalid
	}
	if decision == domain.DecisionApprove && store.eventHasBlockedParticipant(eventID, memberID) {
		return domain.GameEvent{}, ErrInteractionBlocked
	}

	switch decision {
	case domain.DecisionApprove:
		if event.ConfirmedCount >= event.Capacity {
			return domain.GameEvent{}, ErrInvalid
		}
		store.memberships[eventID][memberID] = domain.MembershipConfirmed
		event.ConfirmedCount++
		event.AttendeeIDs = append(event.AttendeeIDs, memberID)
		store.events[eventID] = event
	case domain.DecisionDecline:
		store.memberships[eventID][memberID] = domain.MembershipDeclined
	default:
		return domain.GameEvent{}, ErrInvalid
	}
	return store.eventForViewer(eventID, userID)
}

func (store *MemoryStore) AddMessage(_ context.Context, eventID, userID, body string) (domain.Message, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	event, exists := store.events[eventID]
	if !exists {
		return domain.Message{}, ErrNotFound
	}
	if store.eventHasBlockedParticipant(eventID, userID) {
		return domain.Message{}, ErrNotFound
	}
	if event.Host.ID != userID && store.memberships[eventID][userID] != domain.MembershipConfirmed {
		return domain.Message{}, ErrForbidden
	}
	body = strings.TrimSpace(body)
	if body == "" || len(body) > 1000 {
		return domain.Message{}, ErrInvalid
	}
	profile := store.profileForUser(userID)
	message := domain.Message{
		ID: fmt.Sprintf("message-%d", len(store.messages[eventID])+1), EventID: eventID,
		AuthorID: userID, Author: profile.DisplayName, Body: body, CreatedAt: time.Now().UTC(),
	}
	store.messages[eventID] = append(store.messages[eventID], message)
	return message, nil
}

func (store *MemoryStore) GetProfile(_ context.Context, userID string) (domain.Profile, error) {
	store.mu.Lock()
	defer store.mu.Unlock()
	return store.profileForUser(userID), nil
}

func (store *MemoryStore) UpdateProfile(_ context.Context, userID string, profile domain.Profile) (domain.Profile, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	current := store.profileForUser(userID)
	if strings.TrimSpace(profile.DisplayName) != "" {
		current.DisplayName = strings.TrimSpace(profile.DisplayName)
	}
	if strings.TrimSpace(profile.Neighborhood) != "" {
		current.Neighborhood = strings.TrimSpace(profile.Neighborhood)
	}
	if profile.Bio != "" {
		current.Bio = strings.TrimSpace(profile.Bio)
	}
	store.profiles[userID] = current
	return current, nil
}

func (store *MemoryStore) GetPreferences(_ context.Context, userID string) (domain.Preferences, error) {
	store.mu.Lock()
	defer store.mu.Unlock()
	return store.preferencesForUser(userID), nil
}

func (store *MemoryStore) UpdatePreferences(_ context.Context, userID string, preferences domain.Preferences) (domain.Preferences, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	if preferences.RadiusKM < 1 || preferences.RadiusKM > 50 {
		return domain.Preferences{}, ErrInvalid
	}
	if preferences.ReminderMinutes == 0 {
		preferences.ReminderMinutes = store.preferencesForUser(userID).ReminderMinutes
	}
	store.preferences[userID] = preferences
	return preferences, nil
}

func (store *MemoryStore) profileForUser(userID string) domain.Profile {
	if profile, exists := store.profiles[userID]; exists {
		return profile
	}
	profile := domain.Profile{
		ID: userID, DisplayName: "Toronto player", Neighborhood: "Toronto", ReliabilityPercent: 100,
	}
	store.profiles[userID] = profile
	return profile
}

func (store *MemoryStore) preferencesForUser(userID string) domain.Preferences {
	if preferences, exists := store.preferences[userID]; exists {
		return preferences
	}
	preferences := domain.Preferences{RadiusKM: 5, PushReminders: true, ReminderMinutes: 60}
	store.preferences[userID] = preferences
	return preferences
}
