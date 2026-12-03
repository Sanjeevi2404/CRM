'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useAuth } from '@/hooks/use-auth';

export interface DepartmentChannel {
  id: string;
  channel_name: string;
  phone_number_id: string;
  display_phone_number?: string | null;
  verified_name?: string | null;
  is_default: boolean;
}

export interface DepartmentPipeline {
  id: string;
  name: string;
  department_id?: string | null;
}

export interface Department {
  id: string;
  account_id: string;
  name: string;
  description?: string | null;
  color: string;
  channels: DepartmentChannel[];
  pipelines?: DepartmentPipeline[];
  member_count: number;
  created_at: string;
  updated_at: string;
}

interface DepartmentContextValue {
  departments: Department[];
  activeDepartmentId: string; // 'all' or department.id
  activeDepartment: Department | null;
  setActiveDepartmentId: (id: string) => void;
  canViewAllDepartments: boolean;
  loading: boolean;
  refreshDepartments: () => Promise<void>;
}

const DepartmentContext = createContext<DepartmentContextValue | undefined>(undefined);

const STORAGE_KEY = 'wacrm_active_department_id';

export function DepartmentProvider({ children }: { children: React.ReactNode }) {
  const { accountRole, profileLoading } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [activeDepartmentId, setActiveDepartmentIdState] = useState<string>('all');
  const [loading, setLoading] = useState(true);

  const canViewAllDepartments =
    accountRole === 'owner' || accountRole === 'admin';

  const fetchDepartments = useCallback(async () => {
    try {
      const res = await fetch('/api/departments');
      if (res.ok) {
        const data = await res.json();
        const list = (data.departments || []) as Department[];
        setDepartments(list);
      }
    } catch (err) {
      console.error('[DepartmentProvider] Failed to fetch departments:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        setActiveDepartmentIdState(stored);
      }
    } catch {
      // ignore
    }

    fetchDepartments();
  }, [fetchDepartments]);

  // Lock agent/viewer out of 'all' and invalid department IDs
  useEffect(() => {
    if (profileLoading || loading) return;
    if (!canViewAllDepartments) {
      if (departments.length > 0) {
        const isValid = departments.some((d) => d.id === activeDepartmentId);
        if (!isValid) {
          setActiveDepartmentIdState(departments[0].id);
        }
      } else {
        setActiveDepartmentIdState('none');
      }
    } else if (
      activeDepartmentId !== 'all' &&
      departments.length > 0 &&
      !departments.some((d) => d.id === activeDepartmentId)
    ) {
      setActiveDepartmentIdState('all');
    }
  }, [canViewAllDepartments, departments, activeDepartmentId, profileLoading, loading]);

  const setActiveDepartmentId = (id: string) => {
    if (!canViewAllDepartments && id === 'all') return;
    setActiveDepartmentIdState(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // ignore
    }
  };

  const activeDepartment =
    activeDepartmentId === 'all' || activeDepartmentId === 'none'
      ? null
      : departments.find((d) => d.id === activeDepartmentId) || null;

  return (
    <DepartmentContext.Provider
      value={{
        departments,
        activeDepartmentId,
        activeDepartment,
        setActiveDepartmentId,
        canViewAllDepartments,
        loading,
        refreshDepartments: fetchDepartments,
      }}
    >
      {children}
    </DepartmentContext.Provider>
  );
}

export function useDepartment() {
  const context = useContext(DepartmentContext);
  if (!context) {
    return {
      departments: [],
      activeDepartmentId: 'all',
      activeDepartment: null,
      setActiveDepartmentId: () => {},
      canViewAllDepartments: true,
      loading: false,
      refreshDepartments: async () => {},
    };
  }
  return context;
}
