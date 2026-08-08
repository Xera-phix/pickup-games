package store

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/luke/pickup-games/services/api/internal/domain"
)

type PostgresStore struct {
	pool *pgxpool.Pool
}

var _ Store = (*PostgresStore)(nil)

const eventSelectSQL = `
select
  event.id::text,
  event.game,
  event.title,
  event.description,
  event.image_key,
  event.host_id,
  host.display_name,
  host.games_hosted,
  host.reliability_percent,
  event.starts_at,
  event.duration_minutes,
  event.neighborhood,
  event.venue_name,
  case
    when event.host_id = $1 or viewer_membership.state = 'confirmed'
      then coalesce(private_details.exact_address, '')
    else ''
  end,
  event.distance_km::double precision,
  event.capacity,
  event.confirmed_count,
  event.admission_policy,
  event.difficulty,
  event.teaching_level,
  event.status,
  array(
    select membership.user_id
    from public.memberships membership
    where membership.event_id = event.id and membership.state = 'confirmed'
    order by membership.joined_at, membership.user_id
  ),
  coalesce(viewer_membership.state, 'none')
from public.events event
join public.profiles host on host.id = event.host_id
left join public.event_private_details private_details on private_details.event_id = event.id
left join public.memberships viewer_membership
	on viewer_membership.event_id = event.id and viewer_membership.user_id = $1
where (
	event.host_id = $1
	or (
		not exists (
			select 1
			from public.blocks block
			where (block.blocker_id = $1 and block.blocked_id = event.host_id)
				 or (block.blocker_id = event.host_id and block.blocked_id = $1)
		)
		and not exists (
			select 1
			from public.memberships participant
			join public.blocks block
				on (block.blocker_id = $1 and block.blocked_id = participant.user_id)
				or (block.blocker_id = participant.user_id and block.blocked_id = $1)
			where participant.event_id = event.id
				and participant.state = 'confirmed'
		)
	)
)
`

func NewPostgresStore(ctx context.Context, databaseURL string) (*PostgresStore, error) {
	config, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("parse DATABASE_URL: %w", err)
	}
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		return nil, fmt.Errorf("create PostgreSQL pool: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		return nil, fmt.Errorf("connect to DATABASE_URL: %w", err)
	}
	return &PostgresStore{pool: pool}, nil
}

func (store *PostgresStore) Close() {
	store.pool.Close()
}

func (store *PostgresStore) ListEvents(ctx context.Context, viewerID string) ([]domain.GameEvent, error) {
	rows, err := store.pool.Query(ctx, eventSelectSQL+" order by event.starts_at, event.id", viewerID)
	if err != nil {
		return nil, fmt.Errorf("list events: %w", err)
	}
	defer rows.Close()

	events := make([]domain.GameEvent, 0)
	for rows.Next() {
		event, err := scanEvent(rows)
		if err != nil {
			return nil, fmt.Errorf("scan event list: %w", err)
		}
		events = append(events, event)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate event list: %w", err)
	}
	return events, nil
}

func (store *PostgresStore) GetEvent(ctx context.Context, eventID, viewerID string) (domain.GameEvent, error) {
	parsedID, err := parseEventID(eventID)
	if err != nil {
		return domain.GameEvent{}, err
	}
	event, err := scanEvent(store.pool.QueryRow(ctx, eventSelectSQL+" and event.id = $2", viewerID, parsedID))
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.GameEvent{}, ErrNotFound
	}
	if err != nil {
		return domain.GameEvent{}, fmt.Errorf("get event: %w", err)
	}
	return event, nil
}

func (store *PostgresStore) CreateEvent(ctx context.Context, userID string, input domain.CreateEventInput) (domain.GameEvent, error) {
	game := strings.TrimSpace(input.Game)
	title := strings.TrimSpace(input.Title)
	neighborhood := strings.TrimSpace(input.Neighborhood)
	venueName := strings.TrimSpace(input.VenueName)
	exactAddress := strings.TrimSpace(input.ExactAddress)
	if game == "" || input.Capacity < 2 || input.DurationMinutes < 30 || neighborhood == "" || venueName == "" || exactAddress == "" {
		return domain.GameEvent{}, ErrInvalid
	}
	if input.AdmissionPolicy != domain.AdmissionInstant && input.AdmissionPolicy != domain.AdmissionApproval {
		return domain.GameEvent{}, ErrInvalid
	}
	if title == "" {
		title = game
	}

	tx, err := store.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return domain.GameEvent{}, fmt.Errorf("begin create event: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if err := ensureProfile(ctx, tx, userID); err != nil {
		return domain.GameEvent{}, err
	}
	var eventID string
	err = tx.QueryRow(ctx, `
insert into public.events (
  host_id, game, title, description, image_key, starts_at, duration_minutes,
  neighborhood, venue_name, distance_km, capacity, confirmed_count,
  admission_policy, difficulty, teaching_level, status
)
values ($1, $2, $3, $4, 'cascadia', $5, $6, $7, $8, 1.8, $9, 1, $10, $11, $12, 'open')
returning id::text
`, userID, game, title, strings.TrimSpace(input.Description), input.StartsAt, input.DurationMinutes,
		neighborhood, venueName, input.Capacity, string(input.AdmissionPolicy),
		strings.TrimSpace(input.Difficulty), strings.TrimSpace(input.TeachingLevel)).Scan(&eventID)
	if err != nil {
		return domain.GameEvent{}, fmt.Errorf("insert event: %w", err)
	}
	if _, err := tx.Exec(ctx, `
insert into public.event_private_details (event_id, exact_address)
values ($1, $2)
`, eventID, exactAddress); err != nil {
		return domain.GameEvent{}, fmt.Errorf("insert event address: %w", err)
	}
	if _, err := tx.Exec(ctx, `
insert into public.memberships (event_id, user_id, state)
values ($1, $2, 'confirmed')
`, eventID, userID); err != nil {
		return domain.GameEvent{}, fmt.Errorf("insert host membership: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.GameEvent{}, fmt.Errorf("commit create event: %w", err)
	}
	return store.GetEvent(ctx, eventID, userID)
}

func (store *PostgresStore) JoinEvent(ctx context.Context, eventID, userID string) (domain.GameEvent, error) {
	parsedID, err := parseEventID(eventID)
	if err != nil {
		return domain.GameEvent{}, err
	}
	tx, err := store.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return domain.GameEvent{}, fmt.Errorf("begin join event: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var hostID, admissionPolicy, status string
	var capacity, confirmedCount int
	err = tx.QueryRow(ctx, `
select host_id, capacity, confirmed_count, admission_policy, status
from public.events
where id = $1
for update
`, parsedID).Scan(&hostID, &capacity, &confirmedCount, &admissionPolicy, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.GameEvent{}, ErrNotFound
	}
	if err != nil {
		return domain.GameEvent{}, fmt.Errorf("lock event for join: %w", err)
	}
	if status != "open" {
		return domain.GameEvent{}, ErrInvalid
	}
	if userID != hostID {
		blocked, err := hasBlockedEventParticipant(ctx, tx, parsedID, userID)
		if err != nil {
			return domain.GameEvent{}, err
		}
		if blocked {
			return domain.GameEvent{}, ErrInteractionBlocked
		}
	}

	var currentState string
	err = tx.QueryRow(ctx, `
select state from public.memberships where event_id = $1 and user_id = $2
`, parsedID, userID).Scan(&currentState)
	if err == nil && activeMembership(currentState) {
		if err := tx.Commit(ctx); err != nil {
			return domain.GameEvent{}, fmt.Errorf("commit idempotent join: %w", err)
		}
		return store.GetEvent(ctx, eventID, userID)
	}
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return domain.GameEvent{}, fmt.Errorf("read membership for join: %w", err)
	}
	if userID == hostID {
		currentState = string(domain.MembershipConfirmed)
	} else if confirmedCount >= capacity {
		currentState = string(domain.MembershipWaitlisted)
	} else if admissionPolicy == string(domain.AdmissionApproval) {
		currentState = string(domain.MembershipPending)
	} else {
		currentState = string(domain.MembershipConfirmed)
		if _, err := tx.Exec(ctx, `
update public.events set confirmed_count = confirmed_count + 1 where id = $1
`, parsedID); err != nil {
			return domain.GameEvent{}, fmt.Errorf("consume event capacity: %w", err)
		}
	}

	if err := ensureProfile(ctx, tx, userID); err != nil {
		return domain.GameEvent{}, err
	}
	if _, err := tx.Exec(ctx, `
insert into public.memberships (event_id, user_id, state)
values ($1, $2, $3)
on conflict (event_id, user_id) do update
set state = excluded.state,
    joined_at = case when memberships.state = 'left' then now() else memberships.joined_at end
`, parsedID, userID, currentState); err != nil {
		return domain.GameEvent{}, fmt.Errorf("upsert event membership: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.GameEvent{}, fmt.Errorf("commit join event: %w", err)
	}
	return store.GetEvent(ctx, eventID, userID)
}

func (store *PostgresStore) LeaveEvent(ctx context.Context, eventID, userID string) (domain.GameEvent, error) {
	parsedID, err := parseEventID(eventID)
	if err != nil {
		return domain.GameEvent{}, err
	}
	tx, err := store.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return domain.GameEvent{}, fmt.Errorf("begin leave event: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var hostID, status string
	err = tx.QueryRow(ctx, `
select host_id, status from public.events where id = $1 for update
`, parsedID).Scan(&hostID, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.GameEvent{}, ErrNotFound
	}
	if err != nil {
		return domain.GameEvent{}, fmt.Errorf("lock event for leave: %w", err)
	}
	if hostID == userID {
		return domain.GameEvent{}, ErrForbidden
	}

	var currentState string
	err = tx.QueryRow(ctx, `
select state from public.memberships where event_id = $1 and user_id = $2
`, parsedID, userID).Scan(&currentState)
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return domain.GameEvent{}, fmt.Errorf("read membership for leave: %w", err)
	}
	if currentState == string(domain.MembershipConfirmed) {
		if _, err := tx.Exec(ctx, `
update public.events set confirmed_count = greatest(confirmed_count - 1, 0) where id = $1
`, parsedID); err != nil {
			return domain.GameEvent{}, fmt.Errorf("release event capacity: %w", err)
		}
	}

	if err := ensureProfile(ctx, tx, userID); err != nil {
		return domain.GameEvent{}, err
	}
	if _, err := tx.Exec(ctx, `
insert into public.memberships (event_id, user_id, state)
values ($1, $2, 'left')
on conflict (event_id, user_id) do update set state = 'left'
`, parsedID, userID); err != nil {
		return domain.GameEvent{}, fmt.Errorf("mark membership left: %w", err)
	}
	if currentState == string(domain.MembershipConfirmed) && status == "open" {
		if err := promoteWaitlistedMember(ctx, tx, parsedID); err != nil {
			return domain.GameEvent{}, err
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.GameEvent{}, fmt.Errorf("commit leave event: %w", err)
	}
	return store.GetEvent(ctx, eventID, userID)
}

func promoteWaitlistedMember(ctx context.Context, tx pgx.Tx, eventID pgtype.UUID) error {
	rows, err := tx.Query(ctx, `
select user_id
from public.memberships
where event_id = $1 and state = 'waitlisted'
order by joined_at, user_id
for update
`, eventID)
	if err != nil {
		return fmt.Errorf("list waitlisted members for promotion: %w", err)
	}
	candidates := make([]string, 0)
	for rows.Next() {
		var userID string
		if err := rows.Scan(&userID); err != nil {
			rows.Close()
			return fmt.Errorf("scan waitlisted member for promotion: %w", err)
		}
		candidates = append(candidates, userID)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return fmt.Errorf("read waitlisted members for promotion: %w", err)
	}

	for _, userID := range candidates {
		blocked, err := hasBlockedEventParticipant(ctx, tx, eventID, userID)
		if err != nil {
			return err
		}
		if blocked {
			continue
		}
		if _, err := tx.Exec(ctx, `
update public.memberships set state = 'confirmed' where event_id = $1 and user_id = $2
`, eventID, userID); err != nil {
			return fmt.Errorf("promote waitlisted member: %w", err)
		}
		if _, err := tx.Exec(ctx, `
update public.events set confirmed_count = confirmed_count + 1 where id = $1
`, eventID); err != nil {
			return fmt.Errorf("consume promoted capacity: %w", err)
		}
		return nil
	}
	return nil
}

func (store *PostgresStore) CancelEvent(ctx context.Context, eventID, userID string) (domain.GameEvent, error) {
	parsedID, err := parseEventID(eventID)
	if err != nil {
		return domain.GameEvent{}, err
	}
	tx, err := store.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return domain.GameEvent{}, fmt.Errorf("begin cancel event: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var hostID, status string
	err = tx.QueryRow(ctx, `select host_id, status from public.events where id = $1 for update`, parsedID).Scan(&hostID, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.GameEvent{}, ErrNotFound
	}
	if err != nil {
		return domain.GameEvent{}, fmt.Errorf("lock event for cancellation: %w", err)
	}
	if hostID != userID {
		return domain.GameEvent{}, ErrNotHost
	}
	if status == "completed" {
		return domain.GameEvent{}, ErrInvalid
	}
	if status != "cancelled" {
		if _, err := tx.Exec(ctx, `update public.events set status = 'cancelled' where id = $1`, parsedID); err != nil {
			return domain.GameEvent{}, fmt.Errorf("cancel event: %w", err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.GameEvent{}, fmt.Errorf("commit event cancellation: %w", err)
	}
	return store.GetEvent(ctx, eventID, userID)
}

func (store *PostgresStore) ListEventMemberships(ctx context.Context, eventID, userID string) ([]domain.EventMembership, error) {
	parsedID, err := parseEventID(eventID)
	if err != nil {
		return nil, err
	}
	var hostID string
	err = store.pool.QueryRow(ctx, `select host_id from public.events where id = $1`, parsedID).Scan(&hostID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("read event host: %w", err)
	}
	if hostID != userID {
		return nil, ErrNotHost
	}

	rows, err := store.pool.Query(ctx, `
select membership.user_id, profile.display_name, membership.state, profile.reliability_percent
from public.memberships membership
join public.profiles profile on profile.id = membership.user_id
where membership.event_id = $1
order by membership.state, profile.display_name, membership.user_id
`, parsedID)
	if err != nil {
		return nil, fmt.Errorf("list event memberships: %w", err)
	}
	defer rows.Close()

	memberships := make([]domain.EventMembership, 0)
	for rows.Next() {
		var membership domain.EventMembership
		if err := rows.Scan(&membership.UserID, &membership.DisplayName, &membership.State, &membership.ReliabilityPercent); err != nil {
			return nil, fmt.Errorf("scan event membership: %w", err)
		}
		memberships = append(memberships, membership)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate event memberships: %w", err)
	}
	return memberships, nil
}

func (store *PostgresStore) DecideEventRequest(ctx context.Context, eventID, userID, memberID string, decision domain.MembershipDecision) (domain.GameEvent, error) {
	parsedID, err := parseEventID(eventID)
	if err != nil {
		return domain.GameEvent{}, err
	}
	if decision != domain.DecisionApprove && decision != domain.DecisionDecline {
		return domain.GameEvent{}, ErrInvalid
	}

	tx, err := store.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return domain.GameEvent{}, fmt.Errorf("begin request decision: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var hostID, status string
	var capacity, confirmedCount int
	err = tx.QueryRow(ctx, `
select host_id, capacity, confirmed_count, status
from public.events
where id = $1
for update
`, parsedID).Scan(&hostID, &capacity, &confirmedCount, &status)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.GameEvent{}, ErrNotFound
	}
	if err != nil {
		return domain.GameEvent{}, fmt.Errorf("lock event for request decision: %w", err)
	}
	if hostID != userID {
		return domain.GameEvent{}, ErrNotHost
	}
	if status != "open" {
		return domain.GameEvent{}, ErrInvalid
	}

	var state string
	err = tx.QueryRow(ctx, `
select state from public.memberships where event_id = $1 and user_id = $2 for update
`, parsedID, memberID).Scan(&state)
	if errors.Is(err, pgx.ErrNoRows) || state != string(domain.MembershipPending) {
		return domain.GameEvent{}, ErrInvalid
	}
	if err != nil {
		return domain.GameEvent{}, fmt.Errorf("lock pending membership: %w", err)
	}

	nextState := domain.MembershipDeclined
	if decision == domain.DecisionApprove {
		if confirmedCount >= capacity {
			return domain.GameEvent{}, ErrInvalid
		}
		blocked, err := hasBlockedEventParticipant(ctx, tx, parsedID, memberID)
		if err != nil {
			return domain.GameEvent{}, err
		}
		if blocked {
			return domain.GameEvent{}, ErrInteractionBlocked
		}
		nextState = domain.MembershipConfirmed
		if _, err := tx.Exec(ctx, `update public.events set confirmed_count = confirmed_count + 1 where id = $1`, parsedID); err != nil {
			return domain.GameEvent{}, fmt.Errorf("consume approved capacity: %w", err)
		}
	}
	if _, err := tx.Exec(ctx, `update public.memberships set state = $3 where event_id = $1 and user_id = $2`, parsedID, memberID, string(nextState)); err != nil {
		return domain.GameEvent{}, fmt.Errorf("apply request decision: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.GameEvent{}, fmt.Errorf("commit request decision: %w", err)
	}
	return store.GetEvent(ctx, eventID, userID)
}

func (store *PostgresStore) ListMessages(ctx context.Context, eventID, userID string) ([]domain.Message, error) {
	parsedID, err := parseEventID(eventID)
	if err != nil {
		return nil, err
	}
	tx, err := store.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return nil, fmt.Errorf("begin list messages: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := authorizeMessages(ctx, tx, parsedID, userID); err != nil {
		return nil, err
	}

	rows, err := tx.Query(ctx, `
select message.id::text, message.event_id::text, message.author_id, author.display_name,
       message.body, message.created_at
from public.messages message
join public.profiles author on author.id = message.author_id
where message.event_id = $1
	and (exists (
		select 1 from public.events event
		where event.id = message.event_id and event.host_id = $2
	) or not exists (
		select 1 from public.blocks block
		where (block.blocker_id = $2 and block.blocked_id = message.author_id)
			 or (block.blocker_id = message.author_id and block.blocked_id = $2)
	))
order by message.created_at, message.id
`, parsedID, userID)
	if err != nil {
		return nil, fmt.Errorf("list messages: %w", err)
	}
	messages := make([]domain.Message, 0)
	for rows.Next() {
		var message domain.Message
		if err := rows.Scan(&message.ID, &message.EventID, &message.AuthorID, &message.Author, &message.Body, &message.CreatedAt); err != nil {
			rows.Close()
			return nil, fmt.Errorf("scan message: %w", err)
		}
		messages = append(messages, message)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate messages: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit list messages: %w", err)
	}
	return messages, nil
}

func (store *PostgresStore) AddMessage(ctx context.Context, eventID, userID, body string) (domain.Message, error) {
	parsedID, err := parseEventID(eventID)
	if err != nil {
		return domain.Message{}, err
	}
	tx, err := store.pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return domain.Message{}, fmt.Errorf("begin add message: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	if err := authorizeMessages(ctx, tx, parsedID, userID); err != nil {
		return domain.Message{}, err
	}

	body = strings.TrimSpace(body)
	if body == "" || len(body) > 1000 {
		return domain.Message{}, ErrInvalid
	}
	var message domain.Message
	err = tx.QueryRow(ctx, `
with inserted as (
  insert into public.messages (event_id, author_id, body)
  values ($1, $2, $3)
  returning id, event_id, author_id, body, created_at
)
select inserted.id::text, inserted.event_id::text, inserted.author_id, author.display_name,
       inserted.body, inserted.created_at
from inserted
join public.profiles author on author.id = inserted.author_id
`, parsedID, userID, body).Scan(
		&message.ID, &message.EventID, &message.AuthorID, &message.Author, &message.Body, &message.CreatedAt,
	)
	if err != nil {
		return domain.Message{}, fmt.Errorf("insert message: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return domain.Message{}, fmt.Errorf("commit add message: %w", err)
	}
	return message, nil
}

func (store *PostgresStore) GetProfile(ctx context.Context, userID string) (domain.Profile, error) {
	if err := ensureProfile(ctx, store.pool, userID); err != nil {
		return domain.Profile{}, err
	}
	profile, err := scanProfile(store.pool.QueryRow(ctx, profileSelectSQL, userID))
	if err != nil {
		return domain.Profile{}, fmt.Errorf("get profile: %w", err)
	}
	return profile, nil
}

func (store *PostgresStore) UpdateProfile(ctx context.Context, userID string, profile domain.Profile) (domain.Profile, error) {
	if err := ensureProfile(ctx, store.pool, userID); err != nil {
		return domain.Profile{}, err
	}
	updated, err := scanProfile(store.pool.QueryRow(ctx, `
update public.profiles
set display_name = case when btrim($2) <> '' then btrim($2) else display_name end,
    neighborhood = case when btrim($3) <> '' then btrim($3) else neighborhood end,
    bio = case when $4 <> '' then btrim($4) else bio end
where id = $1
returning id, display_name, neighborhood, bio, games_played, games_hosted,
          reliability_percent, late_cancellations, no_shows
`, userID, profile.DisplayName, profile.Neighborhood, profile.Bio))
	if err != nil {
		return domain.Profile{}, fmt.Errorf("update profile: %w", err)
	}
	return updated, nil
}

func (store *PostgresStore) GetPreferences(ctx context.Context, userID string) (domain.Preferences, error) {
	if err := ensurePreferences(ctx, store.pool, userID); err != nil {
		return domain.Preferences{}, err
	}
	preferences, err := scanPreferences(store.pool.QueryRow(ctx, preferencesSelectSQL, userID))
	if err != nil {
		return domain.Preferences{}, fmt.Errorf("get preferences: %w", err)
	}
	return preferences, nil
}

func (store *PostgresStore) UpdatePreferences(ctx context.Context, userID string, preferences domain.Preferences) (domain.Preferences, error) {
	if preferences.RadiusKM < 1 || preferences.RadiusKM > 50 || preferences.ReminderMinutes < 0 || preferences.ReminderMinutes > 10080 {
		return domain.Preferences{}, ErrInvalid
	}
	if err := ensurePreferences(ctx, store.pool, userID); err != nil {
		return domain.Preferences{}, err
	}
	updated, err := scanPreferences(store.pool.QueryRow(ctx, `
update public.preferences
set radius_km = $2,
    push_reminders = $3,
    email_summaries = $4,
    reminder_minutes = case when $5 = 0 then reminder_minutes else $5 end
where user_id = $1
returning radius_km, push_reminders, email_summaries, reminder_minutes
`, userID, preferences.RadiusKM, preferences.PushReminders, preferences.EmailSummaries, preferences.ReminderMinutes))
	if err != nil {
		return domain.Preferences{}, fmt.Errorf("update preferences: %w", err)
	}
	return updated, nil
}

type rowScanner interface {
	Scan(dest ...any) error
}

type databaseExecutor interface {
	Exec(ctx context.Context, sql string, arguments ...any) (pgconn.CommandTag, error)
}

func scanEvent(row rowScanner) (domain.GameEvent, error) {
	var event domain.GameEvent
	var admissionPolicy, membershipState string
	err := row.Scan(
		&event.ID,
		&event.Game,
		&event.Title,
		&event.Description,
		&event.ImageKey,
		&event.Host.ID,
		&event.Host.Name,
		&event.Host.GamesHosted,
		&event.Host.ReliabilityPercent,
		&event.StartsAt,
		&event.DurationMinutes,
		&event.Neighborhood,
		&event.VenueName,
		&event.ExactAddress,
		&event.DistanceKM,
		&event.Capacity,
		&event.ConfirmedCount,
		&admissionPolicy,
		&event.Difficulty,
		&event.TeachingLevel,
		&event.Status,
		&event.AttendeeIDs,
		&membershipState,
	)
	if err != nil {
		return domain.GameEvent{}, err
	}
	event.AdmissionPolicy = domain.AdmissionPolicy(admissionPolicy)
	event.MembershipState = domain.MembershipState(membershipState)
	return event, nil
}

const profileSelectSQL = `
select id, display_name, neighborhood, bio, games_played, games_hosted,
       reliability_percent, late_cancellations, no_shows
from public.profiles
where id = $1
`

func scanProfile(row rowScanner) (domain.Profile, error) {
	var profile domain.Profile
	err := row.Scan(
		&profile.ID,
		&profile.DisplayName,
		&profile.Neighborhood,
		&profile.Bio,
		&profile.GamesPlayed,
		&profile.GamesHosted,
		&profile.ReliabilityPercent,
		&profile.LateCancellations,
		&profile.NoShows,
	)
	return profile, err
}

const preferencesSelectSQL = `
select radius_km, push_reminders, email_summaries, reminder_minutes
from public.preferences
where user_id = $1
`

func scanPreferences(row rowScanner) (domain.Preferences, error) {
	var preferences domain.Preferences
	err := row.Scan(
		&preferences.RadiusKM,
		&preferences.PushReminders,
		&preferences.EmailSummaries,
		&preferences.ReminderMinutes,
	)
	return preferences, err
}

func ensureProfile(ctx context.Context, database databaseExecutor, userID string) error {
	if strings.TrimSpace(userID) == "" {
		return ErrInvalid
	}
	if _, err := database.Exec(ctx, `
insert into public.profiles (id) values ($1) on conflict (id) do nothing
`, userID); err != nil {
		return fmt.Errorf("ensure profile: %w", err)
	}
	return nil
}

func ensurePreferences(ctx context.Context, database databaseExecutor, userID string) error {
	if err := ensureProfile(ctx, database, userID); err != nil {
		return err
	}
	if _, err := database.Exec(ctx, `
insert into public.preferences (user_id) values ($1) on conflict (user_id) do nothing
`, userID); err != nil {
		return fmt.Errorf("ensure preferences: %w", err)
	}
	return nil
}

func authorizeMessages(ctx context.Context, tx pgx.Tx, eventID pgtype.UUID, userID string) error {
	var hostID, membershipState string
	err := tx.QueryRow(ctx, `
select event.host_id, coalesce(membership.state, 'none')
from public.events event
left join public.memberships membership
  on membership.event_id = event.id and membership.user_id = $2
where event.id = $1
for share of event
`, eventID, userID).Scan(&hostID, &membershipState)
	if errors.Is(err, pgx.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return fmt.Errorf("authorize event messages: %w", err)
	}
	if hostID != userID {
		blocked, err := hasBlockedEventParticipant(ctx, tx, eventID, userID)
		if err != nil {
			return err
		}
		if blocked {
			return ErrNotFound
		}
	}
	if hostID != userID && membershipState != string(domain.MembershipConfirmed) {
		return ErrForbidden
	}
	return nil
}

func hasBlockedEventParticipant(ctx context.Context, tx pgx.Tx, eventID pgtype.UUID, userID string) (bool, error) {
	var blocked bool
	err := tx.QueryRow(ctx, `
select exists (
	select 1
	from public.events event
	join public.blocks block
		on (block.blocker_id = $2 and block.blocked_id = event.host_id)
		or (block.blocker_id = event.host_id and block.blocked_id = $2)
	where event.id = $1
)
or exists (
  select 1
  from public.memberships participant
  join public.blocks block
    on (block.blocker_id = $2 and block.blocked_id = participant.user_id)
    or (block.blocker_id = participant.user_id and block.blocked_id = $2)
  where participant.event_id = $1
    and participant.state = 'confirmed'
)
`, eventID, userID).Scan(&blocked)
	if err != nil {
		return false, fmt.Errorf("check event participant block: %w", err)
	}
	return blocked, nil
}

func activeMembership(state string) bool {
	return state == string(domain.MembershipConfirmed) ||
		state == string(domain.MembershipPending) ||
		state == string(domain.MembershipWaitlisted)
}

func parseEventID(eventID string) (pgtype.UUID, error) {
	var parsed pgtype.UUID
	if err := parsed.Scan(eventID); err != nil || !parsed.Valid {
		return pgtype.UUID{}, ErrNotFound
	}
	return parsed, nil
}
