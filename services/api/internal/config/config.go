package config

import (
	"fmt"
	"net"
	"net/url"
	"strings"
)

type Environment string

const (
	Development Environment = "development"
	Production  Environment = "production"
)

type Config struct {
	Environment         Environment
	APIAddress          string
	DatabaseURL         string
	SupabaseIssuer      string
	SupabaseJWKSURL     string
	SupabaseJWTAudience string
	AllowedOrigins      []string
	TrustedProxies      []*net.IPNet
	AllowDemoAuth       bool
}

func Load(getenv func(string) string) (Config, error) {
	environment := Environment(strings.TrimSpace(getenv("APP_ENV")))
	if environment != Development && environment != Production {
		return Config{}, fmt.Errorf("APP_ENV must be development or production")
	}

	allowDemoAuth, err := parseBoolean("ALLOW_DEMO_AUTH", getenv("ALLOW_DEMO_AUTH"))
	if err != nil {
		return Config{}, err
	}
	if environment == Production && allowDemoAuth {
		return Config{}, fmt.Errorf("ALLOW_DEMO_AUTH must be false in production")
	}

	apiAddress := strings.TrimSpace(getenv("API_ADDRESS"))
	if apiAddress == "" {
		apiAddress = ":8080"
	}
	allowedOriginsValue := strings.TrimSpace(getenv("ALLOWED_ORIGINS"))
	trustedProxiesValue := strings.TrimSpace(getenv("TRUSTED_PROXY_CIDRS"))
	configuration := Config{
		Environment:         environment,
		APIAddress:          apiAddress,
		DatabaseURL:         strings.TrimSpace(getenv("DATABASE_URL")),
		SupabaseJWTAudience: strings.TrimSpace(getenv("SUPABASE_JWT_AUDIENCE")),
		AllowDemoAuth:       allowDemoAuth,
	}

	supabaseURL := strings.TrimRight(strings.TrimSpace(getenv("SUPABASE_URL")), "/")
	if environment == Production {
		required := map[string]string{
			"DATABASE_URL":          configuration.DatabaseURL,
			"SUPABASE_URL":          supabaseURL,
			"SUPABASE_JWT_AUDIENCE": configuration.SupabaseJWTAudience,
			"ALLOWED_ORIGINS":       allowedOriginsValue,
		}
		for _, name := range []string{"DATABASE_URL", "SUPABASE_URL", "SUPABASE_JWT_AUDIENCE", "ALLOWED_ORIGINS"} {
			if required[name] == "" {
				return Config{}, fmt.Errorf("%s is required in production", name)
			}
		}
	}

	if supabaseURL != "" {
		if err := validateSupabaseURL(supabaseURL); err != nil {
			return Config{}, err
		}
		configuration.SupabaseIssuer = supabaseURL + "/auth/v1"
		configuration.SupabaseJWKSURL = configuration.SupabaseIssuer + "/.well-known/jwks.json"
	}
	configuration.AllowedOrigins, err = parseAllowedOrigins(allowedOriginsValue, environment)
	if err != nil {
		return Config{}, err
	}
	configuration.TrustedProxies, err = parseCIDRs("TRUSTED_PROXY_CIDRS", trustedProxiesValue)
	if err != nil {
		return Config{}, err
	}
	if environment == Production && len(configuration.TrustedProxies) == 0 {
		return Config{}, fmt.Errorf("TRUSTED_PROXY_CIDRS is required in production")
	}

	return configuration, nil
}

func parseCIDRs(name, value string) ([]*net.IPNet, error) {
	if value == "" {
		return nil, nil
	}
	networks := make([]*net.IPNet, 0, strings.Count(value, ",")+1)
	for _, item := range strings.Split(value, ",") {
		_, network, err := net.ParseCIDR(strings.TrimSpace(item))
		if err != nil {
			return nil, fmt.Errorf("%s must contain only IP CIDRs", name)
		}
		ones, _ := network.Mask.Size()
		if ones == 0 {
			return nil, fmt.Errorf("%s must not trust the entire internet", name)
		}
		networks = append(networks, network)
	}
	return networks, nil
}

func parseAllowedOrigins(value string, environment Environment) ([]string, error) {
	if value == "" {
		return nil, nil
	}
	origins := make([]string, 0, strings.Count(value, ",")+1)
	seen := make(map[string]struct{}, cap(origins))
	for _, item := range strings.Split(value, ",") {
		parsed, err := url.Parse(strings.TrimSpace(item))
		if err != nil || parsed.Opaque != "" || parsed.Host == "" || parsed.User != nil ||
			parsed.RawQuery != "" || parsed.ForceQuery || parsed.Fragment != "" ||
			(parsed.Path != "" && parsed.Path != "/") || strings.Contains(parsed.Host, "*") {
			return nil, fmt.Errorf("ALLOWED_ORIGINS must contain only browser origins")
		}
		scheme := strings.ToLower(parsed.Scheme)
		if (scheme != "http" && scheme != "https") || (environment == Production && scheme != "https") {
			return nil, fmt.Errorf("ALLOWED_ORIGINS must contain only HTTPS origins in production")
		}
		origin := scheme + "://" + strings.ToLower(parsed.Host)
		if _, exists := seen[origin]; exists {
			continue
		}
		seen[origin] = struct{}{}
		origins = append(origins, origin)
	}
	return origins, nil
}

func parseBoolean(name, value string) (bool, error) {
	switch strings.TrimSpace(value) {
	case "", "false":
		return false, nil
	case "true":
		return true, nil
	default:
		return false, fmt.Errorf("%s must be true or false", name)
	}
}

func validateSupabaseURL(value string) error {
	parsed, err := url.Parse(value)
	if err != nil || parsed.Scheme != "https" || parsed.Host == "" || parsed.User != nil || parsed.RawQuery != "" || parsed.Fragment != "" || (parsed.Path != "" && parsed.Path != "/") {
		return fmt.Errorf("SUPABASE_URL must be an HTTPS origin")
	}
	return nil
}
