import React from 'react';
import { render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { vi } from 'vitest';
import Layout from './Layout';

vi.mock('../context/AuthContext', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    useAuth: () => ({
      user: { username: 'testuser', display_name: 'Test User', permissions: ['finding.read', 'policy.read'] },
      logout: vi.fn(),
      hasPermission: (p) => ['finding.read', 'policy.read'].includes(p),
    }),
  };
});

describe('Layout Component', () => {
  it('renders navigation links and user info', () => {
    render(
      <BrowserRouter>
        <Layout>
          <div>Test Child Content</div>
        </Layout>
      </BrowserRouter>
    );

    expect(screen.getAllByText('Aegis SCM').length).toBeGreaterThan(0);
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Policies')).toBeInTheDocument();
    expect(screen.getByText('Test User')).toBeInTheDocument();
    expect(screen.getByText('Test Child Content')).toBeInTheDocument();
    expect(screen.queryByText('Assets')).not.toBeInTheDocument();
  });
});
