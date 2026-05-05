package selfhealing

import (
	"fmt"
	"net/http"
	"time"

	"github.com/shirou/gopsutil/v3/disk"
	"github.com/shirou/gopsutil/v3/mem"
)

// CheckMemory returns used percent and whether it's critical (>85%)
func CheckMemory() (float64, bool, error) {
	v, err := mem.VirtualMemory()
	if err != nil {
		return 0, false, err
	}
	used := v.UsedPercent
	return used, used >= 85.0, nil
}

// CheckDisk returns used percent for path and whether it's critical (>90%)
func CheckDisk(path string) (float64, bool, error) {
	usage, err := disk.Usage(path)
	if err != nil {
		return 0, false, err
	}
	used := usage.UsedPercent
	return used, used >= 90.0, nil
}

// CheckOllama pings the configured Ollama base URL health endpoint
func CheckOllama(baseURL string) (bool, error) {
	if baseURL == "" {
		return false, fmt.Errorf("ollama url not configured")
	}
	client := &http.Client{Timeout: 3 * time.Second}
	url := baseURL
	if url[len(url)-1] == '/' {
		url = url[:len(url)-1]
	}
	url = url + "/v1/health"
	res, err := client.Get(url)
	if err != nil {
		return false, err
	}
	defer res.Body.Close()
	return res.StatusCode >= 200 && res.StatusCode < 300, nil
}
