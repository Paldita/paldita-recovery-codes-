package ollama

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"time"
)

// Simple ollama client with a single Completion helper.
// This is intentionally small and defensive: it uses a timeout and
// treats non-200 as an error.

type Client struct {
	BaseURL    string
	HTTPClient *http.Client
}

func NewClient(baseURL string) *Client {
	return &Client{
		BaseURL:    baseURL,
		HTTPClient: &http.Client{Timeout: 10 * time.Second},
	}
}

type completionRequest struct {
	Model    string `json:"model"`
	Prompt   string `json:"prompt"`
	MaxTokens int   `json:"max_tokens,omitempty"`
}

type completionChoice struct {
	Text string `json:"text"`
}

type completionResponse struct {
	Choices []completionChoice `json:"choices"`
}

func (c *Client) Complete(model string, prompt string) (string, error) {
	if c.BaseURL == "" {
		return "", fmt.Errorf("ollama base url not configured")
	}
	reqBody := completionRequest{Model: model, Prompt: prompt, MaxTokens: 512}
	b, _ := json.Marshal(reqBody)
	url := c.BaseURL
	if url[len(url)-1] == '/' {
		url = url[:len(url)-1]
	}
	url = url + "/v1/completions"
	res, err := c.HTTPClient.Post(url, "application/json", bytes.NewReader(b))
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	if res.StatusCode < 200 || res.StatusCode >= 300 {
		return "", fmt.Errorf("ollama returned status %d", res.StatusCode)
	}
	var cr completionResponse
	if err := json.NewDecoder(res.Body).Decode(&cr); err != nil {
		return "", err
	}
	if len(cr.Choices) == 0 {
		return "", nil
	}
	return cr.Choices[0].Text, nil
}
