package store

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/luke/pickup-games/services/api/internal/domain"
)

func (store *PostgresStore) BlockUser(ctx context.Context, userID, targetUserID string) (domain.UserBlock, error) {
	userID = strings.TrimSpace(userID)
	targetUserID = strings.TrimSpace(targetUserID)
	if userID == "" || targetUserID == "" {
		return domain.UserBlock{}, ErrInvalid
	}
	if userID == targetUserID {
		return domain.UserBlock{}, ErrSelfTarget
	}
	if err := ensureProfile(ctx, store.pool, userID); err != nil {
		return domain.UserBlock{}, err
	}
	var block domain.UserBlock
	err := store.pool.QueryRow(ctx, `
with target as (
  select id, display_name from public.profiles where id = $2
), inserted as (
  insert into public.blocks (blocker_id, blocked_id)
  select $1, target.id from target
  on conflict (blocker_id, blocked_id) do update set blocked_id = excluded.blocked_id
  returning blocked_id, created_at
)
select inserted.blocked_id, target.display_name, inserted.created_at
from inserted
join target on target.id = inserted.blocked_id
`, userID, targetUserID).Scan(&block.BlockedUserID, &block.DisplayName, &block.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.UserBlock{}, ErrNotFound
	}
	if err != nil {
		return domain.UserBlock{}, fmt.Errorf("block user: %w", err)
	}
	return block, nil
}

func (store *PostgresStore) UnblockUser(ctx context.Context, userID, targetUserID string) error {
	userID = strings.TrimSpace(userID)
	targetUserID = strings.TrimSpace(targetUserID)
	if userID == "" || targetUserID == "" {
		return ErrInvalid
	}
	if userID == targetUserID {
		return ErrSelfTarget
	}
	if _, err := store.pool.Exec(ctx, `delete from public.blocks where blocker_id = $1 and blocked_id = $2`, userID, targetUserID); err != nil {
		return fmt.Errorf("unblock user: %w", err)
	}
	return nil
}

func (store *PostgresStore) ListBlocks(ctx context.Context, userID string) ([]domain.UserBlock, error) {
	rows, err := store.pool.Query(ctx, `
select block.blocked_id, profile.display_name, block.created_at
from public.blocks block
join public.profiles profile on profile.id = block.blocked_id
where block.blocker_id = $1
order by block.created_at, block.blocked_id
`, userID)
	if err != nil {
		return nil, fmt.Errorf("list blocks: %w", err)
	}
	defer rows.Close()
	blocks := make([]domain.UserBlock, 0)
	for rows.Next() {
		var block domain.UserBlock
		if err := rows.Scan(&block.BlockedUserID, &block.DisplayName, &block.CreatedAt); err != nil {
			return nil, fmt.Errorf("scan block: %w", err)
		}
		blocks = append(blocks, block)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate blocks: %w", err)
	}
	return blocks, nil
}

func (store *PostgresStore) CreateConductReport(ctx context.Context, userID string, input domain.ConductReportInput) (domain.ConductReport, error) {
	input, err := normalizeConductReport(userID, input)
	if err != nil {
		return domain.ConductReport{}, err
	}
	if err := ensureProfile(ctx, store.pool, userID); err != nil {
		return domain.ConductReport{}, err
	}
	var eventID any
	if input.EventID != "" {
		parsedEventID, err := parseEventID(input.EventID)
		if err != nil {
			return domain.ConductReport{}, err
		}
		eventID = parsedEventID
	}
	var report domain.ConductReport
	err = store.pool.QueryRow(ctx, `
insert into public.reports (reporter_id, reported_user_id, event_id, category, details)
select $1, $2, $3::uuid, $4, $5
where exists (select 1 from public.profiles where id = $2)
  and ($3::uuid is null or exists (select 1 from public.events where id = $3::uuid))
returning id::text, reported_user_id, coalesce(event_id::text, ''), category, details, status, created_at
`, userID, input.ReportedUserID, eventID, input.Category, input.Details).Scan(
		&report.ID, &report.ReportedUserID, &report.EventID, &report.Category,
		&report.Details, &report.Status, &report.CreatedAt,
	)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ConductReport{}, ErrNotFound
	}
	if err != nil {
		return domain.ConductReport{}, fmt.Errorf("create conduct report: %w", err)
	}
	return report, nil
}

func (store *PostgresStore) RequestAccountDeletion(ctx context.Context, userID string) (domain.AccountDeletionRequest, error) {
	userID = strings.TrimSpace(userID)
	if userID == "" {
		return domain.AccountDeletionRequest{}, ErrInvalid
	}
	if err := ensureProfile(ctx, store.pool, userID); err != nil {
		return domain.AccountDeletionRequest{}, err
	}
	var request domain.AccountDeletionRequest
	err := store.pool.QueryRow(ctx, `
insert into public.account_deletion_requests (user_id)
values ($1)
on conflict (user_id) do update set user_id = excluded.user_id
returning id::text, status, requested_at
`, userID).Scan(&request.ID, &request.Status, &request.RequestedAt)
	if err != nil {
		return domain.AccountDeletionRequest{}, fmt.Errorf("request account deletion: %w", err)
	}
	return request, nil
}

func (store *PostgresStore) GetAccountDeletionRequest(ctx context.Context, userID string) (domain.AccountDeletionRequest, error) {
	var request domain.AccountDeletionRequest
	err := store.pool.QueryRow(ctx, `
select id::text, status, requested_at
from public.account_deletion_requests
where user_id = $1
`, userID).Scan(&request.ID, &request.Status, &request.RequestedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.AccountDeletionRequest{}, ErrNotFound
	}
	if err != nil {
		return domain.AccountDeletionRequest{}, fmt.Errorf("get account deletion request: %w", err)
	}
	return request, nil
}
