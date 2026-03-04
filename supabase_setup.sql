-- SmartHanger Supabase Setup

-- 1. Create the clothes table
CREATE TABLE IF NOT EXISTS public.clothes (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    image_path TEXT NOT NULL,
    category TEXT,
    primary_colors TEXT[],
    style_tags TEXT[],
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Enable Row Level Security (RLS) on the clothes table
ALTER TABLE public.clothes ENABLE ROW LEVEL SECURITY;

-- 3. RLS Policies for the clothes table
-- Users can only see their own clothes
CREATE POLICY "Users can view their own clothes"
ON public.clothes FOR SELECT
USING (auth.uid() = user_id);

-- Users can insert their own clothes
CREATE POLICY "Users can insert their own clothes"
ON public.clothes FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Users can update their own clothes
CREATE POLICY "Users can update their own clothes"
ON public.clothes FOR UPDATE
USING (auth.uid() = user_id);

-- Users can delete their own clothes
CREATE POLICY "Users can delete their own clothes"
ON public.clothes FOR DELETE
USING (auth.uid() = user_id);

-- 4. Setup RLS for the storage bucket 'clothes-images'
-- Note: Assuming the bucket is already created as you mentioned.
-- Enable RLS for the storage.objects table if not already
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- Users can upload their own images to the 'clothes-images' bucket
CREATE POLICY "Users can upload their own images"
ON storage.objects FOR INSERT
WITH CHECK (
    bucket_id = 'clothes-images' AND 
    auth.uid() = owner
);

-- Users can view their own images
CREATE POLICY "Users can view their own images"
ON storage.objects FOR SELECT
USING (
    bucket_id = 'clothes-images' AND 
    auth.uid() = owner
);

-- Users can delete their own images
CREATE POLICY "Users can delete their own images"
ON storage.objects FOR DELETE
USING (
    bucket_id = 'clothes-images' AND 
    auth.uid() = owner
);
