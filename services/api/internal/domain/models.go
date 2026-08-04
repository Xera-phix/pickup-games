package domain

import "time"

type AdmissionPolicy string

const (
	AdmissionInstant  AdmissionPolicy = "instant"
	AdmissionApproval AdmissionPolicy = "approval"
)

type MembershipState string

const (
	MembershipNone       MembershipState = "none"
	MembershipPending    MembershipState = "pending"
	MembershipConfirmed  MembershipState = "confirmed"
	MembershipWaitlisted MembershipState = "waitlisted"
	MembershipDeclined   MembershipState = "declined"
	MembershipLeft       MembershipState = "left"
)

type MembershipDecision string

const (
	DecisionApprove MembershipDecision = "approve"
	DecisionDecline MembershipDecision = "decline"
)

type EventMembership struct {
	UserID             string          `json:"userId"`
	DisplayName        string          `json:"displayName"`
	State              MembershipState `json:"state"`
	ReliabilityPercent int             `json:"reliabilityPercent"`
}

type HostSummary struct {
	ID                 string `json:"id"`
	Name               string `json:"name"`
	GamesHosted        int    `json:"gamesHosted"`
	ReliabilityPercent int    `json:"reliabilityPercent"`
}

type GameEvent struct {
	ID              string          `json:"id"`
	Game            string          `json:"game"`
	Title           string          `json:"title"`
	Description     string          `json:"description"`
	ImageKey        string          `json:"imageKey"`
	Host            HostSummary     `json:"host"`
	StartsAt        time.Time       `json:"startsAt"`
	DurationMinutes int             `json:"durationMinutes"`
	Neighborhood    string          `json:"neighborhood"`
	VenueName       string          `json:"venueName"`
	ExactAddress    string          `json:"exactAddress,omitempty"`
	DistanceKM      float64         `json:"distanceKm"`
	Capacity        int             `json:"capacity"`
	ConfirmedCount  int             `json:"confirmedCount"`
	AdmissionPolicy AdmissionPolicy `json:"admissionPolicy"`
	Difficulty      string          `json:"difficulty"`
	TeachingLevel   string          `json:"teachingLevel"`
	Status          string          `json:"status"`
	AttendeeIDs     []string        `json:"-"`
	MembershipState MembershipState `json:"membershipState"`
}

type Message struct {
	ID        string    `json:"id"`
	EventID   string    `json:"eventId"`
	AuthorID  string    `json:"authorId"`
	Author    string    `json:"author"`
	Body      string    `json:"body"`
	CreatedAt time.Time `json:"createdAt"`
}

type CreateEventInput struct {
	Game            string          `json:"game"`
	Title           string          `json:"title"`
	Description     string          `json:"description"`
	StartsAt        time.Time       `json:"startsAt"`
	DurationMinutes int             `json:"durationMinutes"`
	Neighborhood    string          `json:"neighborhood"`
	VenueName       string          `json:"venueName"`
	ExactAddress    string          `json:"exactAddress"`
	Capacity        int             `json:"capacity"`
	AdmissionPolicy AdmissionPolicy `json:"admissionPolicy"`
	Difficulty      string          `json:"difficulty"`
	TeachingLevel   string          `json:"teachingLevel"`
}

type Profile struct {
	ID                 string `json:"id"`
	DisplayName        string `json:"displayName"`
	Neighborhood       string `json:"neighborhood"`
	Bio                string `json:"bio"`
	GamesPlayed        int    `json:"gamesPlayed"`
	GamesHosted        int    `json:"gamesHosted"`
	ReliabilityPercent int    `json:"reliabilityPercent"`
	LateCancellations  int    `json:"lateCancellations"`
	NoShows            int    `json:"noShows"`
}

type Preferences struct {
	RadiusKM        int  `json:"radiusKm"`
	PushReminders   bool `json:"pushReminders"`
	EmailSummaries  bool `json:"emailSummaries"`
	ReminderMinutes int  `json:"reminderMinutes"`
}

type UserBlock struct {
	BlockedUserID string    `json:"blockedUserId"`
	DisplayName   string    `json:"displayName"`
	CreatedAt     time.Time `json:"createdAt"`
}

type ConductReportInput struct {
	ReportedUserID string `json:"reportedUserId"`
	EventID        string `json:"eventId,omitempty"`
	Category       string `json:"category"`
	Details        string `json:"details"`
}

type ConductReport struct {
	ID             string    `json:"id"`
	ReportedUserID string    `json:"reportedUserId"`
	EventID        string    `json:"eventId,omitempty"`
	Category       string    `json:"category"`
	Details        string    `json:"-"`
	Status         string    `json:"status"`
	CreatedAt      time.Time `json:"createdAt"`
}

type AccountDeletionRequest struct {
	ID          string    `json:"id"`
	Status      string    `json:"status"`
	RequestedAt time.Time `json:"requestedAt"`
}
