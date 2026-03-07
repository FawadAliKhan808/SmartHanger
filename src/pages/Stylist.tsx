import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { groq } from '../lib/groq';
import { Sparkles, Search, Loader2, RefreshCw } from 'lucide-react';
import ClothingCard, { type ClothingItem } from '../components/ClothingCard';

export default function Stylist() {
    const [event, setEvent] = useState('');
    const [loading, setLoading] = useState(false);
    const [suggestion, setSuggestion] = useState<{
        explanation: string;
        items: ClothingItem[];
    } | null>(null);
    const [errorText, setErrorText] = useState('');

    const handleStyleMe = async (e?: React.FormEvent, isRetry: boolean = false) => {
        if (e) e.preventDefault();
        if (!event.trim()) return;

        setLoading(true);
        setErrorText('');

        // Save current suggestion IDs if we are retrying so we can exclude them
        const excludedIds = isRetry && suggestion ? suggestion.items.map(i => i.id) : [];

        if (!isRetry) {
            setSuggestion(null);
        }

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not authenticated');

            // 1. Fetch entire wardrobe
            const { data: wardrobe, error: dbError } = await supabase
                .from('clothes')
                .select('id, category, primary_colors, style_tags, image_path')
                .eq('user_id', user.id);

            if (dbError) throw dbError;
            if (!wardrobe || wardrobe.length === 0) {
                throw new Error("Your wardrobe is empty! Upload some clothes first.");
            }

            // 2. Prepare context for Gemini
            const wardrobeContext = wardrobe.map(item => ({
                id: item.id,
                category: item.category,
                colors: item.primary_colors,
                tags: item.style_tags
            }));

            let prompt = `You are an elite personal AI stylist.
      The user is going to: "${event}".
      Here is their available wardrobe (in JSON): ${JSON.stringify(wardrobeContext)}
      
      Pick exactly 1 top, 1 bottom, and 1 pair of shoes (and optionally 1 jacket/layer if appropriate) that perfectly matches the event's vibe.
      Ensure you ONLY select items from the provided wardrobe array by matching their exact \`id\`s.`;

            if (excludedIds.length > 0) {
                prompt += `\n\nIMPORTANT: The user explicitly requested a DIFFERENT outfit combination than last time. You MUST NOT select any of the following item IDs unless absolutely forced to: ${JSON.stringify(excludedIds)}. Find alternative items in the wardrobe!`;
            }

            prompt += `\n\nReturn a STRICT JSON response (NO markdown formatting, NO backticks, just the raw JSON object) with these fields:
      - explanation: A short, stylish paragraph explaining why this outfit is perfect for the event.
      - selected_item_ids: Array of string IDs corresponding to the items you chose.`;

            // 3. Ask Groq for a JSON response
            const chatCompletion = await groq.chat.completions.create({
                messages: [
                    {
                        role: "user",
                        content: prompt
                    }
                ],
                model: "meta-llama/llama-4-scout-17b-16e-instruct",
                response_format: { type: "json_object" }
            });

            const responseText = chatCompletion.choices[0]?.message?.content || "{}";
            const parsed = JSON.parse(responseText);

            if (!parsed.selected_item_ids || !Array.isArray(parsed.selected_item_ids)) {
                throw new Error("Failed to generate a valid outfit. Try again.");
            }

            // 4. Map returned IDs to actual objects
            const selectedItems = wardrobe.filter(w => parsed.selected_item_ids.includes(w.id));

            // 5. Fetch signed URLs for these specific items so they render natively
            const imagePaths = selectedItems.map(item => item.image_path);
            const { data: signedUrlsData, error: signedUrlsError } = await supabase.storage
                .from('clothes-images')
                .createSignedUrls(imagePaths, 3600); // 1 hour expiry

            if (signedUrlsError) {
                console.error('Error fetching signed URLs for outfit:', signedUrlsError);
            }

            const urlMap = new Map();
            if (signedUrlsData) {
                signedUrlsData.forEach(file => {
                    urlMap.set(file.path, file.signedUrl);
                });
            }

            const itemsWithUrls = selectedItems.map(item => ({
                ...item,
                signed_url: urlMap.get(item.image_path) || null
            }));

            setSuggestion({
                explanation: parsed.explanation || "Thoughtfully curated just for you.",
                items: itemsWithUrls as ClothingItem[]
            });

        } catch (err: any) {
            console.error(err);
            setErrorText(err.message || 'An error occurred while generating style.');
        } finally {
            setLoading(false);
        }
    };

    // no-op delete just to satisfy the ClothingCard props in read-only mode, or let them actually delete it!
    const handleNoopDelete = () => {
        alert("You cannot delete an item from the Stylist view.");
    };

    return (
        <div className="p-6 md:p-10 max-w-5xl mx-auto min-h-screen">
            <div className="text-center mb-10">
                <div className="w-16 h-16 mx-auto bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-500/20 mb-6">
                    <Sparkles className="w-8 h-8 text-white" />
                </div>
                <h1 className="text-4xl font-bold text-white tracking-tight mb-4">The AI Stylist</h1>
                <p className="text-gray-400 max-w-xl mx-auto text-lg">
                    Tell me where you're going, and I'll craft the perfect outfit from your wardrobe.
                </p>
            </div>

            <form onSubmit={handleStyleMe} className="max-w-2xl mx-auto relative z-10 mb-12">
                <div className="relative group">
                    <div className="absolute inset-0 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 rounded-3xl blur opacity-25 group-hover:opacity-40 transition-opacity duration-500"></div>
                    <div className="relative glass-panel rounded-3xl p-2 flex items-center">
                        <input
                            type="text"
                            value={event}
                            onChange={(e) => setEvent(e.target.value)}
                            placeholder="e.g. Summer beach wedding, Tech startup interview..."
                            className="flex-1 bg-transparent border-none text-white px-6 py-4 placeholder-gray-500 focus:outline-none focus:ring-0 text-lg"
                            required
                        />
                        <button
                            type="submit"
                            disabled={loading}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl p-4 mr-1 transition-all flex items-center justify-center min-w-[60px] disabled:opacity-70 disabled:active:scale-100 active:scale-[0.98]"
                        >
                            {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : <Search className="w-6 h-6" />}
                        </button>
                    </div>
                </div>

                {errorText && (
                    <div className="mt-4 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-center text-sm">
                        {errorText}
                    </div>
                )}
            </form>

            {/* Results Section */}
            {suggestion && (
                <div className="animate-in fade-in slide-in-from-bottom-8 duration-700 pb-20 md:pb-0">
                    <div className="glass-panel p-8 rounded-3xl mb-10 relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-8 opacity-10">
                            <Sparkles className="w-32 h-32" />
                        </div>
                        <h2 className="text-2xl font-bold text-white mb-4 relative z-10">Stylist's Thoughts</h2>
                        <p className="text-gray-300 text-lg leading-relaxed relative z-10">
                            {suggestion.explanation}
                        </p>
                    </div>

                    <h3 className="text-2xl font-bold text-white mb-6">Your Outfit</h3>
                    <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-6">
                        {suggestion.items.map((item) => (
                            <ClothingCard
                                key={item.id}
                                item={item}
                                onDelete={handleNoopDelete}
                            />
                        ))}
                    </div>

                    <div className="mt-12 text-center">
                        <button
                            onClick={() => handleStyleMe(undefined, true)}
                            disabled={loading}
                            className="inline-flex items-center text-gray-400 hover:text-white transition-colors disabled:opacity-50"
                        >
                            <RefreshCw className="w-5 h-5 mr-2" />
                            Not feeling this? Try another combination
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
