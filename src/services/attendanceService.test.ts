import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { createSubject, logAttendance } from './attendanceService';

describe('attendanceService validation & payloads', () => {
  it('rejects empty subject names before hitting Supabase', async () => {
    const mockClient = { from: vi.fn() } as unknown as SupabaseClient;
    await expect(
      createSubject(mockClient, 'user-1', { name: '   ' }),
    ).rejects.toThrow('Subject name is required.');
    expect(mockClient.from).not.toHaveBeenCalled();
  });

  it('rejects invalid dates when logging attendance', async () => {
    const mockClient = { from: vi.fn() } as unknown as SupabaseClient;
    await expect(
      logAttendance(mockClient, 'user-1', {
        subject_id: 'sub-1',
        session_date: '2026-02-30',
        status: 'attended',
      }),
    ).rejects.toThrow('Please choose a valid date');
    expect(mockClient.from).not.toHaveBeenCalled();
  });

  it('clamps subject target and initial counts when creating a subject', async () => {
    const single = vi.fn().mockResolvedValue({
      data: { id: 'sub-1', name: 'Linear Algebra' },
      error: null,
    });
    const select = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select });
    const from = vi.fn().mockReturnValue({ insert });
    const mockClient = { from } as unknown as SupabaseClient;

    await createSubject(mockClient, 'user-1', {
      name: '  Linear Algebra ',
      code: ' MATH101 ',
      target_percentage: 150,
      initial_attended: -3,
      initial_missed: 2.9,
    });

    expect(from).toHaveBeenCalledWith('subjects');
    expect(insert).toHaveBeenCalledWith({
      user_id: 'user-1',
      name: 'Linear Algebra',
      code: 'MATH101',
      target_percentage: 100,
      initial_attended: 0,
      initial_missed: 2,
    });
  });

  it('surfaces Supabase plain PostgrestError messages instead of swallowing them', async () => {
    const single = vi.fn().mockResolvedValue({
      data: null,
      error: {
        message: 'Could not find the table public.subjects in the schema cache',
        details: null,
        hint: 'Run 001_initial_schema.sql',
        code: 'PGRST205',
      },
    });
    const select = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select });
    const from = vi.fn().mockReturnValue({ insert });
    const mockClient = { from } as unknown as SupabaseClient;

    await expect(
      createSubject(mockClient, 'user-1', { name: 'Operating Systems' }),
    ).rejects.toThrow(
      'Could not find the table public.subjects in the schema cache (Run 001_initial_schema.sql)',
    );
  });
});
