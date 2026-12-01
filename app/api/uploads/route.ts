import { NextResponse } from 'next/server';
import { httpErrorResponse } from '@/lib/auth/acl';
import { requireUser } from '@/lib/auth/session';
import { saveUpload } from '@/lib/uploads';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    await requireUser(request);

    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: 'file is required' }, { status: 400 });
    }

    if (!file.type.startsWith('image/')) {
      return NextResponse.json({ error: 'Please select an image file' }, { status: 400 });
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: 'Image must be under 5MB' }, { status: 400 });
    }

    const saved = await saveUpload(file);
    return NextResponse.json(saved);
  } catch (error) {
    const { status, body } = httpErrorResponse(error);
    if (status >= 500) console.error('Upload error:', error);
    return NextResponse.json(status >= 500 ? { error: 'Failed to upload image' } : body, {
      status,
    });
  }
}
