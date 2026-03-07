import React, { useState, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { groq } from '../lib/groq';
import { UploadCloud, Camera, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import imageCompression from 'browser-image-compression';

// Simple UUID generator fallback if package is not installed
const generateUUID = () => {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        const r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
};

export default function Upload() {
    const [file, setFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [isCompressing, setIsCompressing] = useState(false);

    const [status, setStatus] = useState<'idle' | 'uploading' | 'analyzing' | 'saving' | 'success' | 'error'>('idle');
    const [errorMsg, setErrorMsg] = useState('');

    const fileInputRef = useRef<HTMLInputElement>(null);
    const cameraInputRef = useRef<HTMLInputElement>(null);
    const navigate = useNavigate();

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            const selectedFile = e.target.files[0];
            if (!selectedFile.type.startsWith('image/')) {
                setErrorMsg('Please upload an image file');
                setStatus('error');
                return;
            }
            handleImageUpload(selectedFile);
        }
    };

    const handleImageUpload = async (imageFile: File) => {
        setIsCompressing(true);
        setStatus('idle');
        setErrorMsg('');

        try {
            const options = {
                maxSizeMB: 2, // Max size in MB
                maxWidthOrHeight: 1920, // Max width or height
                useWebWorker: true // Use web worker for compression
            };

            const compressedFile = await imageCompression(imageFile, options);

            setFile(compressedFile);
            const url = URL.createObjectURL(compressedFile);
            setPreviewUrl(url);
        } catch (error: any) {
            console.error("Compression error:", error);
            setErrorMsg("Failed to compress image.");
            setStatus("error");
        } finally {
            setIsCompressing(false);
        }
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            const selectedFile = e.dataTransfer.files[0];
            if (!selectedFile.type.startsWith('image/')) {
                setErrorMsg('Please upload an image file');
                setStatus('error');
                return;
            }
            handleImageUpload(selectedFile);
        }
    };

    // Convert File to Base64 String with Data URI prefix
    async function fileToBase64Url(file: File): Promise<string> {
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => {
                const result = reader.result as string;
                // If the prefix exists, replace it with the mandated generic one, else add it.
                const base64Data = result.split(',')[1];
                resolve(`data:image/jpeg;base64,${base64Data}`);
            };
            reader.readAsDataURL(file);
        });
    }

    const handleUpload = async () => {
        if (!file) return;

        try {
            // 1. Get current user
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not authenticated');

            setStatus('uploading');

            // 2. Upload to Supabase Storage
            const fileExt = file.name.split('.').pop();
            const fileName = `${user.id}/${generateUUID()}.${fileExt}`;

            const { error: uploadError } = await supabase.storage
                .from('clothes-images')
                .upload(fileName, file);

            if (uploadError) throw uploadError;

            setStatus('analyzing');

            // 3. Analyze with Groq
            const base64ImageUrl = await fileToBase64Url(file);
            const promptContent = `You are a fashion cataloging assistant. Analyze this clothing item.
      Return a STRICT JSON response (NO markdown formatting, just the raw JSON object) with these fields:
      - category: The main type of clothing (e.g., "T-shirt", "Jeans", "Sneakers", "Jacket", "Dress"). Keep it simple and single-word if possible.
      - primary_colors: Array of 1 to 3 dominant colors as strings.
      - style_tags: Array of 2 to 5 stylistic contexts (e.g., "Casual", "Formal", "Summer", "Vintage", "Minimalist").`;

            let responseText = "{}";

            try {
                const chatCompletion = await groq.chat.completions.create({
                    messages: [
                        {
                            role: "user",
                            content: [
                                { type: "text", text: promptContent },
                                { type: "image_url", image_url: { url: base64ImageUrl } }
                            ]
                        }
                    ],
                    model: "meta-llama/llama-4-scout-17b-16e-instruct",
                    response_format: { type: "json_object" }
                });

                responseText = chatCompletion.choices[0]?.message?.content || "{}";
            } catch (apiErr: any) {
                if (apiErr.status === 429 || apiErr.message?.toLowerCase().includes('rate limit')) {
                    // Quick toast simulation
                    setErrorMsg("Groq is busy, retrying in 2s...");
                    setStatus('error'); // Pauses the UI with the specific message

                    // Simple retry logic
                    await new Promise(r => setTimeout(r, 2000));
                    setStatus('analyzing');
                    const retryCompletion = await groq.chat.completions.create({
                        messages: [
                            {
                                role: "user",
                                content: [
                                    { type: "text", text: promptContent },
                                    { type: "image_url", image_url: { url: base64ImageUrl } }
                                ]
                            }
                        ],
                        model: "meta-llama/llama-4-scout-17b-16e-instruct",
                        response_format: { type: "json_object" }
                    });
                    responseText = retryCompletion.choices[0]?.message?.content || "{}";
                } else {
                    throw apiErr;
                }
            }

            const metadata = JSON.parse(responseText);

            setStatus('saving');

            // 4. Save to Database
            const { error: dbError } = await supabase
                .from('clothes')
                .insert({
                    user_id: user.id,
                    image_path: fileName,
                    category: metadata.category || 'Unknown',
                    primary_colors: metadata.primary_colors || [],
                    style_tags: metadata.style_tags || [],
                });

            if (dbError) throw dbError;

            setStatus('success');

            // Redirect after brief delay
            setTimeout(() => {
                navigate('/');
            }, 1500);

        } catch (err: any) {
            console.error(err);
            setErrorMsg(err.message || 'An error occurred during however long this process takes.');
            setStatus('error');
        }
    };

    return (
        <div className="p-6 md:p-10 max-w-3xl mx-auto">
            <h1 className="text-3xl font-bold text-white tracking-tight mb-2">Add to Wardrobe</h1>
            <p className="text-gray-400 mb-8">Upload a piece of clothing and let AI categorize it for you.</p>

            <div className="bg-white/5 border border-white/10 rounded-3xl p-6 shadow-xl backdrop-blur-sm">

                {!previewUrl ? (
                    <div className="space-y-4">
                        <div
                            className={`border-2 border-dashed rounded-2xl flex flex-col items-center justify-center p-12 transition-all cursor-pointer ${isDragging ? 'border-indigo-500 bg-indigo-500/10' : 'border-white/20 hover:border-white/40 hover:bg-white/5'
                                }`}
                            onDragOver={handleDragOver}
                            onDragLeave={handleDragLeave}
                            onDrop={handleDrop}
                            onClick={() => fileInputRef.current?.click()}
                        >
                            {isCompressing ? (
                                <div className="flex flex-col items-center text-indigo-400">
                                    <Loader2 className="w-12 h-12 animate-spin mb-4" />
                                    <p className="font-medium">Compressing Image...</p>
                                </div>
                            ) : (
                                <>
                                    <div className="w-16 h-16 bg-white/10 rounded-full flex items-center justify-center mb-4">
                                        <UploadCloud className="w-8 h-8 text-gray-400" />
                                    </div>
                                    <p className="text-white font-medium text-lg mb-1">Click to upload or drag and drop</p>
                                    <p className="text-gray-500 text-sm">SVG, PNG, or JPG formats</p>
                                </>
                            )}
                            <input
                                type="file"
                                ref={fileInputRef}
                                onChange={handleFileChange}
                                accept="image/*"
                                className="hidden"
                                disabled={isCompressing}
                            />
                        </div>

                        <div className="relative flex items-center py-2">
                            <div className="flex-grow border-t border-white/10"></div>
                            <span className="flex-shrink-0 mx-4 text-gray-500 text-sm uppercase tracking-wider">or</span>
                            <div className="flex-grow border-t border-white/10"></div>
                        </div>

                        <div className="relative overflow-hidden w-full bg-white/5 border border-white/10 hover:bg-white/10 rounded-2xl transition-all">
                            <button
                                type="button"
                                disabled={isCompressing}
                                className="w-full text-white font-medium py-4 flex justify-center items-center disabled:opacity-50"
                            >
                                {isCompressing ? (
                                    <><Loader2 className="w-5 h-5 mr-3 animate-spin" /> Processing...</>
                                ) : (
                                    <><Camera className="w-5 h-5 mr-3" /> Take Photo</>
                                )}
                            </button>
                            <input
                                type="file"
                                ref={cameraInputRef}
                                onChange={handleFileChange}
                                accept="image/*"
                                capture="environment"
                                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                disabled={isCompressing}
                            />
                        </div>
                    </div>
                ) : (
                    <div className="space-y-6">
                        <div className="relative rounded-2xl overflow-hidden bg-black/40 flex justify-center items-center h-80 border border-white/10">
                            <img src={previewUrl} alt="Preview" className="h-full object-contain" />
                            <button
                                onClick={() => {
                                    setPreviewUrl(null);
                                    setFile(null);
                                    setStatus('idle');
                                }}
                                className="absolute top-4 right-4 bg-black/60 text-white p-2 text-sm rounded-lg hover:bg-black/80 backdrop-blur-md"
                                disabled={status !== 'idle' && status !== 'error'}
                            >
                                Change Image
                            </button>
                        </div>

                        {status === 'error' && (
                            <div className="flex items-start bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-red-400">
                                <AlertCircle className="w-5 h-5 mr-3 mt-0.5" />
                                <span>{errorMsg}</span>
                            </div>
                        )}

                        {status === 'success' ? (
                            <div className="flex items-center justify-center bg-green-500/10 border border-green-500/20 rounded-xl p-6 text-green-400">
                                <CheckCircle2 className="w-6 h-6 mr-3" />
                                <span className="font-medium text-lg">Successfully added to wardrobe! Redirecting...</span>
                            </div>
                        ) : (
                            <button
                                onClick={handleUpload}
                                disabled={status !== 'idle' && status !== 'error'}
                                className="w-full bg-indigo-600 text-white font-semibold rounded-2xl py-4 flex justify-center items-center hover:bg-indigo-700 active:scale-[0.98] transition-all disabled:opacity-70 disabled:active:scale-100 disabled:cursor-not-allowed shadow-[0_0_20px_rgba(99,102,241,0.2)]"
                            >
                                {status === 'idle' && 'Upload and Analyze'}
                                {status === 'uploading' && <><Loader2 className="w-5 h-5 animate-spin mr-3" /> Uploading to secure storage...</>}
                                {status === 'analyzing' && <><Loader2 className="w-5 h-5 animate-spin mr-3" /> AI is analyzing image...</>}
                                {status === 'saving' && <><Loader2 className="w-5 h-5 animate-spin mr-3" /> Saving metadata...</>}
                                {status === 'error' && 'Try Again'}
                            </button>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
