'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import FramerEditorShell from '@/components/framer-editor/FramerEditorShell';
import {
  blocksToCanvasElements,
  canvasElementsToBlocks,
  extractBrandColor,
} from '@/components/framer-editor/orbitBridge';
import type { CanvasElement } from '@/components/framer-editor/types';
import { Block } from '@/types/schema';

interface ProtectedEditPageProps {
  slug: string;
  initialData: {
    brand_color?: string;
    logo_url?: string;
    config: Block[];
  };
}

interface SessionUser {
  id: string;
  email: string;
  display_name: string;
  avatar_color: string;
}

interface SessionCompany {
  id: string;
  slug: string;
  name: string;
  role: string;
}

export default function ProtectedEditPage({ slug, initialData }: ProtectedEditPageProps) {
  const router = useRouter();
  const [isChecking, setIsChecking] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [docVersion, setDocVersion] = useState(0);
  const [formData, setFormData] = useState<{
    brand_color: string;
    logo_url: string;
    hero_background_url: string;
    config: Block[];
  } | null>(null);
  const [publishStatus, setPublishStatus] = useState<'idle' | 'publishing' | 'published'>('idle');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'conflict'>('idle');

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const res = await fetch('/api/auth/me', { credentials: 'include' });
        if (!res.ok) {
          router.push(`/login?next=/${slug}/edit`);
          return;
        }
        const data = (await res.json()) as {
          user: SessionUser;
          companies: SessionCompany[];
        };
        const match = data.companies.find((c) => c.slug === slug);
        if (!match) {
          router.push('/login?next=/' + slug + '/edit');
          return;
        }
        if (cancelled) return;
        setUser(data.user);
        setCompanyId(match.id);
        setIsChecking(false);
      } catch (err) {
        console.error('Session check failed', err);
        router.push('/login');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [slug, router]);

  useEffect(() => {
    if (!companyId || isChecking) return;

    let isMounted = true;

    const fetchPageConfig = async () => {
      try {
        setIsLoading(true);
        const response = await fetch(`/api/page-configs/${companyId}`, {
          credentials: 'include',
        });
        const pageConfig = response.ok ? await response.json() : null;

        if (!isMounted) return;

        let contentBlocks: Block[] = [];
        if (pageConfig?.config) {
          if (typeof pageConfig.config === 'string') {
            try {
              contentBlocks = JSON.parse(pageConfig.config);
            } catch (e) {
              console.error('Error parsing config:', e);
              contentBlocks = [];
            }
          } else if (Array.isArray(pageConfig.config)) {
            contentBlocks = pageConfig.config;
          }
        }

        if (isMounted) {
          setDocVersion(typeof pageConfig?.version === 'number' ? pageConfig.version : 0);
          setFormData({
            brand_color: pageConfig?.brand_color || initialData.brand_color || '#3b82f6',
            logo_url: pageConfig?.logo_url || '',
            hero_background_url: pageConfig?.hero_background_url || '',
            config: contentBlocks.length ? contentBlocks : initialData.config || [],
          });
        }
      } catch (err) {
        console.error('Error fetching page config:', err);
        if (isMounted) {
          setFormData({
            brand_color: initialData.brand_color || '#3b82f6',
            logo_url: '',
            hero_background_url: '',
            config: initialData.config || [],
          });
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    fetchPageConfig();

    return () => {
      isMounted = false;
    };
  }, [companyId, isChecking, initialData]);

  const canvasElements = useMemo(() => {
    if (!formData) return undefined;
    return blocksToCanvasElements(formData.config, formData.brand_color);
  }, [formData]);

  if (isChecking || isLoading) {
    return (
      <div className="framer-editor fixed inset-0 flex items-center justify-center bg-black">
        <p className="text-[#888] text-sm">Loading…</p>
      </div>
    );
  }

  if (!formData || !companyId || !user) {
    return null;
  }

  const persistDraft = async (elements: CanvasElement[]) => {
    const blocks = canvasElementsToBlocks(elements);
    const brand_color = extractBrandColor(elements, formData.brand_color);

    const response = await fetch(`/api/page-configs/${companyId}`, {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        config: blocks,
        brand_color,
        logo_url: formData.logo_url || null,
        hero_background_url: formData.hero_background_url || null,
        expectedVersion: docVersion,
      }),
    });

    const payload = await response.json().catch(() => ({}));

    if (response.status === 409) {
      setSaveStatus('conflict');
      if (typeof payload.currentVersion === 'number') {
        setDocVersion(payload.currentVersion);
      }
      if (Array.isArray(payload.config)) {
        setFormData((prev) =>
          prev
            ? {
                ...prev,
                brand_color: payload.brand_color || prev.brand_color,
                config: payload.config,
              }
            : prev
        );
      }
      throw new Error('Someone else saved first — reloaded their version. Save again to overwrite.');
    }

    if (!response.ok) {
      throw new Error(payload.error || 'Failed to save draft');
    }

    if (typeof payload.version === 'number') {
      setDocVersion(payload.version);
    }

    setFormData((prev) =>
      prev
        ? {
            ...prev,
            brand_color,
            config: blocks,
          }
        : prev
    );
  };

  const handlePreview = () => {
    window.open(`/${slug}/careers?preview=true`, '_blank');
  };

  const handleSaveDraft = async (elements: CanvasElement[]) => {
    setSaveStatus('saving');
    try {
      await persistDraft(elements);
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 1500);
    } catch (error) {
      console.error('Save draft error:', error);
      alert(error instanceof Error ? error.message : 'Failed to save draft');
      setSaveStatus((s) => (s === 'conflict' ? 'conflict' : 'idle'));
    }
  };

  const handlePublish = async (elements: CanvasElement[]) => {
    setPublishStatus('publishing');
    try {
      await persistDraft(elements);
      const response = await fetch(`/api/page-configs/${companyId}/publish`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!response.ok) {
        throw new Error('Publish failed');
      }
      setPublishStatus('published');
      setTimeout(() => setPublishStatus('idle'), 1500);
    } catch (error) {
      console.error('Publish error:', error);
      alert(error instanceof Error ? error.message : 'Failed to publish');
      setPublishStatus('idle');
    }
  };

  const publishLabel =
    publishStatus === 'publishing'
      ? 'Publishing…'
      : publishStatus === 'published'
      ? 'Published'
      : 'Publish';

  const saveLabel =
    saveStatus === 'saving'
      ? 'Saving…'
      : saveStatus === 'saved'
      ? 'Saved'
      : saveStatus === 'conflict'
      ? 'Conflict'
      : 'Save';

  return (
    <FramerEditorShell
      key={`${companyId}-${formData.config.length}-${user.id}`}
      projectName={slug || 'Site'}
      branchName="main"
      initialElements={canvasElements}
      companyId={companyId}
      collabEnabled
      onPreview={handlePreview}
      onSaveDraft={handleSaveDraft}
      onPublish={handlePublish}
      publishLabel={publishLabel}
      publishDisabled={publishStatus === 'publishing' || saveStatus === 'saving'}
      saveLabel={saveLabel}
      saveDisabled={saveStatus === 'saving' || publishStatus === 'publishing'}
    />
  );
}
