package store

import (
	"context"
	"fmt"
	"sort"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/luke/pickup-games/services/api/internal/domain"
)

func (store *MemoryStore) BlockUser(_ context.Context, userID, targetUserID string) (domain.UserBlock, error) {
	userID = strings.TrimSpace(userID)
	targetUserID = strings.TrimSpace(targetUserID)
	if userID == "" || targetUserID == "" {
		return domain.UserBlock{}, ErrInvalid
	}
	if userID == targetUserID {
		return domain.UserBlock{}, ErrSelfTarget
	}

	store.mu.Lock()
	defer store.mu.Unlock()
	store.profileForUser(userID)
	target, exists := store.profiles[targetUserID]
	if !exists {
		return domain.UserBlock{}, ErrNotFound
	}
	if store.blocks[userID] == nil {
		store.blocks[userID] = make(map[string]domain.UserBlock)
	}
	if block, exists := store.blocks[userID][targetUserID]; exists {
		return block, nil
	}
	block := domain.UserBlock{
		BlockedUserID: targetUserID, DisplayName: target.DisplayName, CreatedAt: time.Now().UTC(),
	}
	store.blocks[userID][targetUserID] = block
	return block, nil
}

func (store *MemoryStore) UnblockUser(_ context.Context, userID, targetUserID string) error {
	userID = strings.TrimSpace(userID)
	targetUserID = strings.TrimSpace(targetUserID)
	if userID == "" || targetUserID == "" {
		return ErrInvalid
	}
	if userID == targetUserID {
		return ErrSelfTarget
	}
	store.mu.Lock()
	defer store.mu.Unlock()
	delete(store.blocks[userID], targetUserID)
	return nil
}

func (store *MemoryStore) ListBlocks(_ context.Context, userID string) ([]domain.UserBlock, error) {
	store.mu.RLock()
	defer store.mu.RUnlock()
	blocks := make([]domain.UserBlock, 0, len(store.blocks[userID]))
	for _, block := range store.blocks[userID] {
		blocks = append(blocks, block)
	}
	sort.Slice(blocks, func(left, right int) bool {
		if blocks[left].CreatedAt.Equal(blocks[right].CreatedAt) {
			return blocks[left].BlockedUserID < blocks[right].BlockedUserID
		}
		return blocks[left].CreatedAt.Before(blocks[right].CreatedAt)
	})
	return blocks, nil
}

func (store *MemoryStore) CreateConductReport(_ context.Context, userID string, input domain.ConductReportInput) (domain.ConductReport, error) {
	input, err := normalizeConductReport(userID, input)
	if err != nil {
		return domain.ConductReport{}, err
	}
	store.mu.Lock()
	defer store.mu.Unlock()
	store.profileForUser(userID)
	if _, exists := store.profiles[input.ReportedUserID]; !exists {
		return domain.ConductReport{}, ErrNotFound
	}
	if input.EventID != "" {
		if _, exists := store.events[input.EventID]; !exists {
			return domain.ConductReport{}, ErrNotFound
		}
	}
	report := domain.ConductReport{
		ID: fmt.Sprintf("report-%d", len(store.reports)+1), ReportedUserID: input.ReportedUserID,
		EventID: input.EventID, Category: input.Category, Details: input.Details,
		Status: "open", CreatedAt: time.Now().UTC(),
	}
	store.reports = append(store.reports, report)
	return report, nil
}

func (store *MemoryStore) RequestAccountDeletion(_ context.Context, userID string) (domain.AccountDeletionRequest, error) {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return domain.AccountDeletionRequest{}, ErrInvalid
	}
	store.mu.Lock()
	defer store.mu.Unlock()
	store.profileForUser(userID)
	if request, exists := store.deletions[userID]; exists {
		return request, nil
	}
	request := domain.AccountDeletionRequest{
		ID: fmt.Sprintf("deletion-%d", len(store.deletions)+1), Status: "pending", RequestedAt: time.Now().UTC(),
	}
	store.deletions[userID] = request
	return request, nil
}

func (store *MemoryStore) GetAccountDeletionRequest(_ context.Context, userID string) (domain.AccountDeletionRequest, error) {
	store.mu.RLock()
	defer store.mu.RUnlock()
	request, exists := store.deletions[userID]
	if !exists {
		return domain.AccountDeletionRequest{}, ErrNotFound
	}
	return request, nil
}

func (store *MemoryStore) usersBlocked(leftUserID, rightUserID string) bool {
	if leftUserID == "" || rightUserID == "" || leftUserID == rightUserID {
		return false
	}
	_, leftBlockedRight := store.blocks[leftUserID][rightUserID]
	_, rightBlockedLeft := store.blocks[rightUserID][leftUserID]
	return leftBlockedRight || rightBlockedLeft
}

func normalizeConductReport(userID string, input domain.ConductReportInput) (domain.ConductReportInput, error) {
	userID = strings.TrimSpace(userID)
	input.ReportedUserID = strings.TrimSpace(input.ReportedUserID)
	input.EventID = strings.TrimSpace(input.EventID)
	input.Category = strings.TrimSpace(input.Category)
	input.Details = strings.TrimSpace(input.Details)
	if userID == "" || input.ReportedUserID == "" ||
		utf8.RuneCountInString(input.Category) < 1 || utf8.RuneCountInString(input.Category) > 80 ||
		utf8.RuneCountInString(input.Details) < 1 || utf8.RuneCountInString(input.Details) > 4000 {
		return domain.ConductReportInput{}, ErrInvalid
	}
	if userID == input.ReportedUserID {
		return domain.ConductReportInput{}, ErrSelfTarget
	}
	return input, nil
}
