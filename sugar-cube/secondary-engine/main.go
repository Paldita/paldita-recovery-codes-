package main

import (
	"fmt"
	"os"
	"time"
	"runtime"

	tea "github.com/charmbracelet/bubbletea"
)

type model struct {
	start time.Time
}

func initialModel() model {
	return model{start: time.Now()}
}

func (m model) Init() tea.Cmd {
	return tickCmd()
}

func tickCmd() tea.Cmd {
	return tea.Tick(500*time.Millisecond, func(t time.Time) tea.Msg { return t })
}

func (m model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg.(type) {
	case time.Time:
		return m, tickCmd()
	default:
		return m, nil
	}
}

func (m model) View() string {
	uptime := time.Since(m.start).Truncate(time.Millisecond * 100)
	var mem runtime.MemStats
	runtime.ReadMemStats(&mem)
	return fmt.Sprintf(
		"Sugar Cube Secondary Engine\n\nUptime: %s\nHeapAlloc: %d KB\nGoroutines: %d\n\nPress Ctrl+C to quit\n",
		uptime.String(), mem.HeapAlloc/1024, runtime.NumGoroutine(),
	)
}

func main() {
	p := tea.NewProgram(initialModel(), tea.WithAltScreen())
	if err := p.Start(); err != nil {
		fmt.Fprintf(os.Stderr, "Error starting TUI: %v\n", err)
		os.Exit(1)
	}
}
