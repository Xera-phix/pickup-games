package auth

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

const (
	testAudience = "authenticated"
	testIssuer   = "https://project.supabase.co/auth/v1"
	testKeyID    = "test-signing-key"
	testSubject  = "62dbad9d-465f-4521-a9a4-27f47a6e9029"
)

func generateECDSAKey(t *testing.T) *ecdsa.PrivateKey {
	t.Helper()
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		t.Fatalf("generate ECDSA key: %v", err)
	}
	return key
}

func validClaims() jwt.MapClaims {
	return jwt.MapClaims{
		"aud": testAudience,
		"exp": time.Now().Add(time.Hour).Unix(),
		"iss": testIssuer,
		"sub": testSubject,
	}
}

func signToken(t *testing.T, method jwt.SigningMethod, key any, claims jwt.MapClaims) string {
	t.Helper()
	token := jwt.NewWithClaims(method, claims)
	token.Header["kid"] = testKeyID
	signed, err := token.SignedString(key)
	if err != nil {
		t.Fatalf("sign token: %v", err)
	}
	return signed
}

func verifierForKey(t *testing.T, key any) Verifier {
	t.Helper()
	verifier, err := NewVerifier(testIssuer, testAudience, func(*jwt.Token) (any, error) {
		return key, nil
	})
	if err != nil {
		t.Fatalf("NewVerifier() error = %v", err)
	}
	return verifier
}

func TestVerifierReturnsSubjectForValidES256Token(t *testing.T) {
	privateKey := generateECDSAKey(t)
	rawToken := signToken(t, jwt.SigningMethodES256, privateKey, validClaims())

	subject, err := verifierForKey(t, &privateKey.PublicKey).Verify(context.Background(), rawToken)
	if err != nil {
		t.Fatalf("Verify() error = %v", err)
	}
	if subject != testSubject {
		t.Fatalf("subject = %q, want %q", subject, testSubject)
	}
}

func TestVerifierReturnsSubjectForValidRS256Token(t *testing.T) {
	privateKey, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatalf("generate RSA key: %v", err)
	}
	rawToken := signToken(t, jwt.SigningMethodRS256, privateKey, validClaims())

	subject, err := verifierForKey(t, &privateKey.PublicKey).Verify(context.Background(), rawToken)
	if err != nil {
		t.Fatalf("Verify() error = %v", err)
	}
	if subject != testSubject {
		t.Fatalf("subject = %q, want %q", subject, testSubject)
	}
}

func TestVerifierRejectsInvalidTokens(t *testing.T) {
	privateKey := generateECDSAKey(t)
	otherKey := generateECDSAKey(t)
	verifier := verifierForKey(t, &privateKey.PublicKey)

	tests := []struct {
		name     string
		rawToken func(t *testing.T) string
		wantErr  error
	}{
		{
			name:     "missing token",
			rawToken: func(*testing.T) string { return "" },
			wantErr:  ErrMissingToken,
		},
		{
			name:     "malformed token",
			rawToken: func(*testing.T) string { return "not-a-jwt" },
			wantErr:  ErrInvalidToken,
		},
		{
			name: "wrong issuer",
			rawToken: func(t *testing.T) string {
				claims := validClaims()
				claims["iss"] = "https://attacker.example/auth/v1"
				return signToken(t, jwt.SigningMethodES256, privateKey, claims)
			},
			wantErr: ErrInvalidToken,
		},
		{
			name: "wrong audience",
			rawToken: func(t *testing.T) string {
				claims := validClaims()
				claims["aud"] = "service_role"
				return signToken(t, jwt.SigningMethodES256, privateKey, claims)
			},
			wantErr: ErrInvalidToken,
		},
		{
			name: "wrong algorithm",
			rawToken: func(t *testing.T) string {
				return signToken(t, jwt.SigningMethodHS256, []byte("shared-secret"), validClaims())
			},
			wantErr: ErrInvalidToken,
		},
		{
			name: "expired token",
			rawToken: func(t *testing.T) string {
				claims := validClaims()
				claims["exp"] = time.Now().Add(-time.Minute).Unix()
				return signToken(t, jwt.SigningMethodES256, privateKey, claims)
			},
			wantErr: ErrInvalidToken,
		},
		{
			name: "missing expiry",
			rawToken: func(t *testing.T) string {
				claims := validClaims()
				delete(claims, "exp")
				return signToken(t, jwt.SigningMethodES256, privateKey, claims)
			},
			wantErr: ErrInvalidToken,
		},
		{
			name: "missing subject",
			rawToken: func(t *testing.T) string {
				claims := validClaims()
				delete(claims, "sub")
				return signToken(t, jwt.SigningMethodES256, privateKey, claims)
			},
			wantErr: ErrInvalidToken,
		},
		{
			name: "wrong signature",
			rawToken: func(t *testing.T) string {
				return signToken(t, jwt.SigningMethodES256, otherKey, validClaims())
			},
			wantErr: ErrInvalidToken,
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			if _, err := verifier.Verify(context.Background(), test.rawToken(t)); !errors.Is(err, test.wantErr) {
				t.Fatalf("Verify() error = %v, want %v", err, test.wantErr)
			}
		})
	}
}

func TestRemoteVerifierUsesSupabaseJWKSDiscovery(t *testing.T) {
	privateKey := generateECDSAKey(t)
	requestedPaths := make(chan string, 1)
	server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		select {
		case requestedPaths <- request.URL.Path:
		default:
		}
		writer.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(writer).Encode(ecdsaJWKS(&privateKey.PublicKey))
	}))
	defer server.Close()

	issuer := server.URL + "/auth/v1"
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	verifier, err := NewRemoteVerifier(ctx, issuer, testAudience)
	if err != nil {
		t.Fatalf("NewRemoteVerifier() error = %v", err)
	}
	claims := validClaims()
	claims["iss"] = issuer
	rawToken := signToken(t, jwt.SigningMethodES256, privateKey, claims)

	if subject, err := verifier.Verify(ctx, rawToken); err != nil || subject != testSubject {
		t.Fatalf("Verify() = %q, %v", subject, err)
	}
	select {
	case path := <-requestedPaths:
		if path != "/auth/v1/.well-known/jwks.json" {
			t.Fatalf("JWKS path = %q", path)
		}
	default:
		t.Fatal("JWKS endpoint was not requested")
	}
}

func TestRemoteVerifierFailsWhenJWKSIsUnavailable(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(writer http.ResponseWriter, _ *http.Request) {
		http.Error(writer, "unavailable", http.StatusServiceUnavailable)
	}))
	defer server.Close()

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	if _, err := NewRemoteVerifier(ctx, server.URL+"/auth/v1", testAudience); err == nil {
		t.Fatal("NewRemoteVerifier() error = nil")
	}
}

func ecdsaJWKS(publicKey *ecdsa.PublicKey) map[string]any {
	x := publicKey.X.FillBytes(make([]byte, 32))
	y := publicKey.Y.FillBytes(make([]byte, 32))
	return map[string]any{
		"keys": []map[string]any{
			{
				"alg": "ES256",
				"crv": "P-256",
				"kid": testKeyID,
				"kty": "EC",
				"use": "sig",
				"x":   base64.RawURLEncoding.EncodeToString(x),
				"y":   base64.RawURLEncoding.EncodeToString(y),
			},
		},
	}
}
