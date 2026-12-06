import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { App } from './App';

describe('Unicraft Scout Frontend Dashboard', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/health')) {
          return new Response(
            JSON.stringify({
              status: 'ok',
              service: 'unicraft-company-scraper-api',
              dbMode: 'local-json',
              timestamp: new Date().toISOString(),
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        if (url.endsWith('/jobs')) {
          return new Response(JSON.stringify({ jobs: [] }), { status: 200 });
        }
        if (url.includes('/companies')) {
          return new Response(JSON.stringify({ companies: [], total: 0 }), { status: 200 });
        }
        if (url.endsWith('/schedules')) {
          return new Response(JSON.stringify({ schedules: [] }), { status: 200 });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    );
  });

  it('renders dashboard header, extraction levels, and online API badge', async () => {
    render(<App />);
    expect(screen.getByText('Unicraft Scout')).toBeInTheDocument();
    expect(screen.getByText('Level 1 — Basic')).toBeInTheDocument();
    expect(screen.getByText('Level 2 — Medium')).toBeInTheDocument();
    expect(screen.getByText('Level 3 — Advanced')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/API Online/i)).toBeInTheDocument();
    });
  });

  it('switches between Seed URLs and Search Query input modes', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Search Query/i }));
    expect(
      screen.getByPlaceholderText(/cloud computing startups in Europe/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Seed URLs/i }));
    expect(screen.getByText(/Validate & Check Reachability/i)).toBeInTheDocument();
  });

  it('navigates across Company Directory, Scheduler, and Job History tabs', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Scheduler/i }));
    expect(screen.getByText(/Create Recurring Schedule/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Company Directory/i }));
    expect(screen.getByText(/All Discovered Companies/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Job History/i }));
    expect(screen.getByText(/Scraping Job History/i)).toBeInTheDocument();
  });
});
