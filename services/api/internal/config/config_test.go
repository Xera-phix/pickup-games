package config

import (
	"net"
	"slices"
	"strings"
	"testing"
)

func lookup(values map[string]string) func(string) string {
	return func(key string) string {
		return values[key]
	}
}

func productionEnvironment() map[string]string {
	return map[string]string{
		"APP_ENV":               "production",
		"API_ADDRESS":           ":9090",
		"DATABASE_URL":          "postgres://database-credential",
		"SUPABASE_URL":          "https://project.supabase.co/",
		"SUPABASE_JWT_AUDIENCE": "authenticated",
		"ALLOWED_ORIGINS":       "https://beta.example.com",
		"TRUSTED_PROXY_CIDRS":   "10.0.0.0/8,2001:db8::/32",
		"ALLOW_DEMO_AUTH":       "false",
	}
}

func TestLoadDevelopmentAllowsOnlyExplicitDemoAuth(t *testing.T) {
	configuration, err := Load(lookup(map[string]string{
		"APP_ENV":         "development",
		"ALLOW_DEMO_AUTH": "true",
	}))
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if configuration.Environment != Development {
		t.Fatalf("Environment = %q, want %q", configuration.Environment, Development)
	}
	if !configuration.AllowDemoAuth {
		t.Fatal("AllowDemoAuth = false, want true")
	}
	if configuration.APIAddress != ":8080" {
		t.Fatalf("APIAddress = %q, want :8080", configuration.APIAddress)
	}
}

func TestLoadProductionDerivesSupabaseEndpoints(t *testing.T) {
	configuration, err := Load(lookup(productionEnvironment()))
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	if configuration.Environment != Production {
		t.Fatalf("Environment = %q, want %q", configuration.Environment, Production)
	}
	if configuration.AllowDemoAuth {
		t.Fatal("AllowDemoAuth = true in production")
	}
	if configuration.SupabaseIssuer != "https://project.supabase.co/auth/v1" {
		t.Fatalf("SupabaseIssuer = %q", configuration.SupabaseIssuer)
	}
	if configuration.SupabaseJWKSURL != "https://project.supabase.co/auth/v1/.well-known/jwks.json" {
		t.Fatalf("SupabaseJWKSURL = %q", configuration.SupabaseJWKSURL)
	}
	if len(configuration.TrustedProxies) != 2 || !configuration.TrustedProxies[0].Contains(net.ParseIP("10.1.2.3")) {
		t.Fatalf("TrustedProxies = %v", configuration.TrustedProxies)
	}
}

func TestLoadParsesCanonicalAllowedOrigins(t *testing.T) {
	values := productionEnvironment()
	values["ALLOWED_ORIGINS"] = " https://beta.example.com,https://admin.example.com/ "
	configuration, err := Load(lookup(values))
	if err != nil {
		t.Fatalf("Load() error = %v", err)
	}
	want := []string{"https://beta.example.com", "https://admin.example.com"}
	if !slices.Equal(configuration.AllowedOrigins, want) {
		t.Fatalf("AllowedOrigins = %v, want %v", configuration.AllowedOrigins, want)
	}
}

func TestLoadRejectsUnsafeAllowedOrigins(t *testing.T) {
	for _, origins := range []string{
		"*",
		"http://beta.example.com",
		"https://beta.example.com/app",
		"https://user@beta.example.com",
	} {
		t.Run(origins, func(t *testing.T) {
			values := productionEnvironment()
			values["ALLOWED_ORIGINS"] = origins
			if _, err := Load(lookup(values)); err == nil || !strings.Contains(err.Error(), "ALLOWED_ORIGINS") {
				t.Fatalf("Load() error = %v", err)
			}
		})
	}
}

func TestLoadProductionRequiresEveryDeploymentInput(t *testing.T) {
	required := []string{"DATABASE_URL", "SUPABASE_URL", "SUPABASE_JWT_AUDIENCE", "ALLOWED_ORIGINS", "TRUSTED_PROXY_CIDRS"}
	for _, missing := range required {
		t.Run(missing, func(t *testing.T) {
			values := productionEnvironment()
			delete(values, missing)

			_, err := Load(lookup(values))
			if err == nil || !strings.Contains(err.Error(), missing) {
				t.Fatalf("Load() error = %v, want safe error naming %s", err, missing)
			}
			if strings.Contains(err.Error(), "database-credential") {
				t.Fatalf("Load() exposed a configuration value: %v", err)
			}
		})
	}
}

func TestLoadRejectsUnsafeProductionAuthConfiguration(t *testing.T) {
	tests := []struct {
		name   string
		change func(map[string]string)
	}{
		{
			name: "insecure Supabase URL",
			change: func(values map[string]string) {
				values["SUPABASE_URL"] = "http://project.supabase.co"
			},
		},
		{
			name: "demo auth",
			change: func(values map[string]string) {
				values["ALLOW_DEMO_AUTH"] = "true"
			},
		},
		{
			name: "malformed trusted proxy",
			change: func(values map[string]string) {
				values["TRUSTED_PROXY_CIDRS"] = "10.0.0.1"
			},
		},
		{
			name: "trust every proxy",
			change: func(values map[string]string) {
				values["TRUSTED_PROXY_CIDRS"] = "0.0.0.0/0"
			},
		},
	}

	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			values := productionEnvironment()
			test.change(values)
			if _, err := Load(lookup(values)); err == nil {
				t.Fatal("Load() error = nil")
			}
		})
	}
}

func TestLoadRejectsMissingUnknownAndMalformedModes(t *testing.T) {
	tests := []map[string]string{
		{},
		{"APP_ENV": "demo"},
		{"APP_ENV": "development", "ALLOW_DEMO_AUTH": "yes"},
	}
	for _, values := range tests {
		if _, err := Load(lookup(values)); err == nil {
			t.Fatalf("Load(%v) error = nil", values)
		}
	}
}
