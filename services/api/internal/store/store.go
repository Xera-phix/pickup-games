package store

import (
	"context"
	"errors"

	"github.com/luke/pickup-games/services/api/internal/domain"
)

var (
	ErrNotFound           = errors.New("not found")
	ErrForbidden          = errors.New("forbidden")
	ErrNotHost            = errors.New("host required")
	ErrInvalid            = errors.New("invalid")
	ErrSelfTarget         = errors.New("cannot target self")
	ErrInteractionBlocked = errors.New("interaction blocked")
)

type Store interface {
	ListEvents(ctx context.Context, viewerID string) ([]domain.GameEvent, error)
	GetEvent(ctx context.Context, eventID, viewerID string) (domain.GameEvent, error)
	CreateEvent(ctx context.Context, userID string, input domain.CreateEventInput) (domain.GameEvent, error)
	JoinEvent(ctx context.Context, eventID, userID string) (domain.GameEvent, error)
	LeaveEvent(ctx context.Context, eventID, userID string) (domain.GameEvent, error)
	CancelEvent(ctx context.Context, eventID, userID string) (domain.GameEvent, error)
	ListEventMemberships(ctx context.Context, eventID, userID string) ([]domain.EventMembership, error)
	DecideEventRequest(ctx context.Context, eventID, userID, memberID string, decision domain.MembershipDecision) (domain.GameEvent, error)
	ListMessages(ctx context.Context, eventID, userID string) ([]domain.Message, error)
	AddMessage(ctx context.Context, eventID, userID, body string) (domain.Message, error)
	GetProfile(ctx context.Context, userID string) (domain.Profile, error)
	UpdateProfile(ctx context.Context, userID string, profile domain.Profile) (domain.Profile, error)
	GetPreferences(ctx context.Context, userID string) (domain.Preferences, error)
	UpdatePreferences(ctx context.Context, userID string, preferences domain.Preferences) (domain.Preferences, error)
	BlockUser(ctx context.Context, userID, targetUserID string) (domain.UserBlock, error)
	UnblockUser(ctx context.Context, userID, targetUserID string) error
	ListBlocks(ctx context.Context, userID string) ([]domain.UserBlock, error)
	CreateConductReport(ctx context.Context, userID string, input domain.ConductReportInput) (domain.ConductReport, error)
	RequestAccountDeletion(ctx context.Context, userID string) (domain.AccountDeletionRequest, error)
	GetAccountDeletionRequest(ctx context.Context, userID string) (domain.AccountDeletionRequest, error)
}
