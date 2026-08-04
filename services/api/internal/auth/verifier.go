package auth

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/MicahParks/keyfunc/v3"
	"github.com/golang-jwt/jwt/v5"
)

var (
	ErrMissingToken = errors.New("missing access token")
	ErrInvalidToken = errors.New("invalid access token")
)

type Verifier interface {
	Verify(ctx context.Context, rawToken string) (subject string, err error)
}

type jwtVerifier struct {
	issuer      string
	audience    string
	keyProvider func(context.Context) jwt.Keyfunc
}

func NewVerifier(issuer, audience string, keyFunc jwt.Keyfunc) (Verifier, error) {
	if keyFunc == nil {
		return nil, fmt.Errorf("create JWT verifier: key function is required")
	}
	return newVerifier(issuer, audience, func(context.Context) jwt.Keyfunc {
		return keyFunc
	})
}

func NewRemoteVerifier(ctx context.Context, issuer, audience string) (Verifier, error) {
	normalizedIssuer := strings.TrimRight(strings.TrimSpace(issuer), "/")
	if normalizedIssuer == "" {
		return nil, fmt.Errorf("create JWT verifier: issuer is required")
	}
	strictInitialFetch := false
	keys, err := keyfunc.NewDefaultOverrideCtx(
		ctx,
		[]string{normalizedIssuer + "/.well-known/jwks.json"},
		keyfunc.Override{
			HTTPTimeout:               5 * time.Second,
			NoErrorReturnFirstHTTPReq: &strictInitialFetch,
			RefreshInterval:           10 * time.Minute,
		},
	)
	if err != nil {
		return nil, fmt.Errorf("load Supabase JWKS: %w", err)
	}
	return newVerifier(normalizedIssuer, audience, keys.KeyfuncCtx)
}

func (verifier *jwtVerifier) Verify(ctx context.Context, rawToken string) (string, error) {
	if strings.TrimSpace(rawToken) == "" {
		return "", ErrMissingToken
	}

	claims := &jwt.RegisteredClaims{}
	token, err := jwt.ParseWithClaims(
		rawToken,
		claims,
		verifier.keyProvider(ctx),
		jwt.WithAudience(verifier.audience),
		jwt.WithExpirationRequired(),
		jwt.WithIssuer(verifier.issuer),
		jwt.WithLeeway(30*time.Second),
		jwt.WithValidMethods([]string{jwt.SigningMethodES256.Alg(), jwt.SigningMethodRS256.Alg()}),
	)
	if err != nil || !token.Valid {
		return "", ErrInvalidToken
	}
	subject := strings.TrimSpace(claims.Subject)
	if subject == "" {
		return "", ErrInvalidToken
	}
	return subject, nil
}

func newVerifier(issuer, audience string, keyProvider func(context.Context) jwt.Keyfunc) (Verifier, error) {
	normalizedIssuer := strings.TrimRight(strings.TrimSpace(issuer), "/")
	if normalizedIssuer == "" {
		return nil, fmt.Errorf("create JWT verifier: issuer is required")
	}
	normalizedAudience := strings.TrimSpace(audience)
	if normalizedAudience == "" {
		return nil, fmt.Errorf("create JWT verifier: audience is required")
	}
	return &jwtVerifier{
		issuer:      normalizedIssuer,
		audience:    normalizedAudience,
		keyProvider: keyProvider,
	}, nil
}
