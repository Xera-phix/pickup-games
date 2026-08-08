package store

import (
	"context"
	"slices"
	"sync"
	"time"

	"github.com/luke/pickup-games/services/api/internal/domain"
)

type MemoryStore struct {
	mu          sync.RWMutex
	events      map[string]domain.GameEvent
	memberships map[string]map[string]domain.MembershipState
	waitlists   map[string][]string
	messages    map[string][]domain.Message
	profiles    map[string]domain.Profile
	preferences map[string]domain.Preferences
	blocks      map[string]map[string]domain.UserBlock
	reports     []domain.ConductReport
	deletions   map[string]domain.AccountDeletionRequest
}

func NewMemoryStore() *MemoryStore {
	events := seedEvents()
	memberships := make(map[string]map[string]domain.MembershipState, len(events))
	waitlists := make(map[string][]string, len(events))
	for eventID, event := range events {
		memberships[eventID] = map[string]domain.MembershipState{
			event.Host.ID: domain.MembershipConfirmed,
		}
		waitlists[eventID] = []string{}
		for _, attendeeID := range event.AttendeeIDs {
			memberships[eventID][attendeeID] = domain.MembershipConfirmed
		}
	}

	profiles := map[string]domain.Profile{
		"dev-user": {
			ID: "dev-user", DisplayName: "Avery Morgan", Neighborhood: "The Annex",
			Bio:         "Usually bringing a medium-weight strategy game and always happy to teach.",
			GamesPlayed: 18, GamesHosted: 4, ReliabilityPercent: 97,
		},
	}
	for _, event := range events {
		profiles[event.Host.ID] = domain.Profile{
			ID: event.Host.ID, DisplayName: event.Host.Name, Neighborhood: "Toronto",
			GamesHosted: event.Host.GamesHosted, ReliabilityPercent: event.Host.ReliabilityPercent,
		}
		for _, attendeeID := range event.AttendeeIDs {
			if _, exists := profiles[attendeeID]; !exists {
				profiles[attendeeID] = domain.Profile{
					ID: attendeeID, DisplayName: "Toronto player", Neighborhood: "Toronto", ReliabilityPercent: 100,
				}
			}
		}
	}

	return &MemoryStore{
		events:      events,
		memberships: memberships,
		waitlists:   waitlists,
		messages: map[string][]domain.Message{
			"wingspan": {
				{
					ID: "message-1", EventID: "wingspan", AuthorID: "maya", Author: "Maya",
					Body:      "I have the base game set up. See you by the front window!",
					CreatedAt: time.Date(2026, time.August, 2, 17, 20, 0, 0, time.FixedZone("EDT", -4*60*60)),
				},
			},
		},
		profiles: profiles,
		preferences: map[string]domain.Preferences{
			"dev-user": {RadiusKM: 5, PushReminders: true, EmailSummaries: false, ReminderMinutes: 60},
		},
		blocks:    make(map[string]map[string]domain.UserBlock),
		reports:   make([]domain.ConductReport, 0),
		deletions: make(map[string]domain.AccountDeletionRequest),
	}
}

func (store *MemoryStore) GetEvent(_ context.Context, eventID, viewerID string) (domain.GameEvent, error) {
	store.mu.RLock()
	defer store.mu.RUnlock()
	return store.eventForViewer(eventID, viewerID)
}

func (store *MemoryStore) JoinEvent(_ context.Context, eventID, userID string) (domain.GameEvent, error) {
	store.mu.Lock()
	defer store.mu.Unlock()

	event, exists := store.events[eventID]
	if !exists {
		return domain.GameEvent{}, ErrNotFound
	}
	if store.eventHasBlockedParticipant(eventID, userID) {
		return domain.GameEvent{}, ErrInteractionBlocked
	}
	if event.Status != "open" {
		return domain.GameEvent{}, ErrInvalid
	}

	state := store.memberships[eventID][userID]
	if state == domain.MembershipConfirmed || state == domain.MembershipPending || state == domain.MembershipWaitlisted {
		return store.eventForViewer(eventID, userID)
	}

	if event.ConfirmedCount >= event.Capacity {
		state = domain.MembershipWaitlisted
		store.waitlists[eventID] = append(store.waitlists[eventID], userID)
	} else if event.AdmissionPolicy == domain.AdmissionApproval {
		state = domain.MembershipPending
	} else {
		state = domain.MembershipConfirmed
		event.ConfirmedCount++
		event.AttendeeIDs = append(event.AttendeeIDs, userID)
		store.events[eventID] = event
	}

	store.memberships[eventID][userID] = state
	return store.eventForViewer(eventID, userID)
}

func (store *MemoryStore) ListMessages(_ context.Context, eventID, userID string) ([]domain.Message, error) {
	store.mu.RLock()
	defer store.mu.RUnlock()

	event, exists := store.events[eventID]
	if !exists {
		return nil, ErrNotFound
	}
	if store.eventHasBlockedParticipant(eventID, userID) {
		return nil, ErrNotFound
	}
	if event.Host.ID != userID && store.memberships[eventID][userID] != domain.MembershipConfirmed {
		return nil, ErrForbidden
	}

	messages := slices.Clone(store.messages[eventID])
	if event.Host.ID != userID {
		messages = slices.DeleteFunc(messages, func(message domain.Message) bool {
			return store.usersBlocked(userID, message.AuthorID)
		})
	}
	return messages, nil
}

func (store *MemoryStore) eventForViewer(eventID, viewerID string) (domain.GameEvent, error) {
	event, exists := store.events[eventID]
	if !exists {
		return domain.GameEvent{}, ErrNotFound
	}
	if store.eventHasBlockedParticipant(eventID, viewerID) {
		return domain.GameEvent{}, ErrNotFound
	}

	event.AttendeeIDs = slices.Clone(event.AttendeeIDs)
	event.MembershipState = store.memberships[eventID][viewerID]
	if event.MembershipState == "" {
		event.MembershipState = domain.MembershipNone
	}
	if event.Host.ID != viewerID && event.MembershipState != domain.MembershipConfirmed {
		event.ExactAddress = ""
	}
	return event, nil
}

func (store *MemoryStore) eventHasBlockedParticipant(eventID, viewerID string) bool {
	event, exists := store.events[eventID]
	if !exists || event.Host.ID == viewerID {
		return false
	}
	if store.usersBlocked(viewerID, event.Host.ID) {
		return true
	}
	for memberID, state := range store.memberships[eventID] {
		if state == domain.MembershipConfirmed && store.usersBlocked(viewerID, memberID) {
			return true
		}
	}
	return false
}

func seedEvents() map[string]domain.GameEvent {
	toronto := time.FixedZone("EDT", -4*60*60)
	return map[string]domain.GameEvent{
		"wingspan": {
			ID: "wingspan", Game: "Wingspan", Title: "Wingspan at Snakes & Lattes",
			Description: "Beginner-friendly table with a full rules teach.", ImageKey: "wingspan",
			Host:     domain.HostSummary{ID: "maya", Name: "Maya Chen", GamesHosted: 8, ReliabilityPercent: 96},
			StartsAt: time.Date(2026, time.August, 2, 19, 0, 0, 0, toronto), DurationMinutes: 90,
			Neighborhood: "The Annex", VenueName: "Snakes & Lattes", ExactAddress: "600 Bloor St W",
			DistanceKM: 1.2, Capacity: 5, ConfirmedCount: 3, AdmissionPolicy: domain.AdmissionInstant,
			Difficulty: "Easy to learn", TeachingLevel: "Rules taught", Status: "open",
			AttendeeIDs: []string{"maya", "jordan", "sam"},
		},
		"ark-nova": {
			ID: "ark-nova", Game: "Ark Nova", Title: "Ark Nova for experienced players",
			Description: "A focused strategy table for players who know the rules.", ImageKey: "arkNova",
			Host:     domain.HostSummary{ID: "liam", Name: "Liam Ortiz", GamesHosted: 12, ReliabilityPercent: 98},
			StartsAt: time.Date(2026, time.August, 3, 18, 30, 0, 0, toronto), DurationMinutes: 240,
			Neighborhood: "Kensington Market", VenueName: "Moonbean Coffee", ExactAddress: "30 St Andrew St",
			DistanceKM: 2.4, Capacity: 4, ConfirmedCount: 3, AdmissionPolicy: domain.AdmissionApproval,
			Difficulty: "Heavy strategy", TeachingLevel: "Know the rules", Status: "open",
			AttendeeIDs: []string{"liam", "priya", "alex"},
		},
		"heat": {
			ID: "heat", Game: "Heat: Pedal to the Metal", Title: "Saturday Heat league warm-up",
			Description: "Fast racing game with a short practice round first.", ImageKey: "heat",
			Host:     domain.HostSummary{ID: "jordan", Name: "Jordan Bell", GamesHosted: 11, ReliabilityPercent: 94},
			StartsAt: time.Date(2026, time.August, 8, 14, 0, 0, 0, toronto), DurationMinutes: 120,
			Neighborhood: "Liberty Village", VenueName: "For The Win", ExactAddress: "3216 Yonge St",
			DistanceKM: 3.4, Capacity: 6, ConfirmedCount: 6, AdmissionPolicy: domain.AdmissionInstant,
			Difficulty: "Easy to learn", TeachingLevel: "First play welcome", Status: "open",
			AttendeeIDs: []string{"jordan", "mina", "chris", "robin", "taylor", "devon"},
		},
	}
}
