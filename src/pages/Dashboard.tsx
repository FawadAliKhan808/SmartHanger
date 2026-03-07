import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import ClothingCard, { type ClothingItem } from '../components/ClothingCard';
import { Loader2, Plus, Filter, LayoutGrid } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Dashboard() {
    const [items, setItems] = useState<ClothingItem[]>([]);
    const [loading, setLoading] = useState(true);

    // Filtering states
    const [categories, setCategories] = useState<string[]>([]);
    const [activeCategory, setActiveCategory] = useState<string | null>(null);
    const [colors, setColors] = useState<string[]>([]);
    const [activeColor, setActiveColor] = useState<string | null>(null);

    const fetchItems = async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;

            const { data, error } = await supabase
                .from('clothes')
                .select('*')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false });

            if (error) throw error;

            if (data && data.length > 0) {
                // Batch request all signed URLs at once
                const imagePaths = data.map(item => item.image_path);
                const { data: signedUrlsData, error: signedUrlsError } = await supabase.storage
                    .from('clothes-images')
                    .createSignedUrls(imagePaths, 3600); // 1 hour expiry

                if (signedUrlsError) {
                    console.error('Error fetching signed URLs batch:', signedUrlsError);
                }

                // Create a map for O(1) lookups
                const urlMap = new Map();
                if (signedUrlsData) {
                    signedUrlsData.forEach(file => {
                        urlMap.set(file.path, file.signedUrl);
                    });
                }

                // Attach the signed URLs directly to the items
                const itemsWithUrls = data.map(item => ({
                    ...item,
                    signed_url: urlMap.get(item.image_path) || null
                }));

                setItems(itemsWithUrls);

                // Extract unique categories for the filter
                const uniqueCategories = Array.from(new Set(itemsWithUrls.map(item => item.category)));
                setCategories(uniqueCategories);

                // Extract unique colors for the filter
                const allColors = itemsWithUrls.flatMap(item => item.primary_colors || []);
                const uniqueColors = Array.from(new Set(allColors));
                setColors(uniqueColors);
            } else {
                setItems([]);
            }

        } catch (error) {
            console.error('Error fetching clothes:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchItems();
    }, []);

    const handleDeleteItem = async (id: string, imagePath: string) => {
        try {
            // 1. Delete image from storage
            const { error: storageError } = await supabase.storage
                .from('clothes-images')
                .remove([imagePath]);

            if (storageError) console.warn('Could not delete storage image, perhaps already empty?', storageError);

            // 2. Delete DB record
            const { error: dbError } = await supabase
                .from('clothes')
                .delete()
                .eq('id', id);

            if (dbError) throw dbError;

            // Update state to remove UI element instantaneously
            setItems(prev => prev.filter(item => item.id !== id));

            // Re-evaluate categories
            const remainingItems = items.filter(item => item.id !== id);
            const uniqueCategories = Array.from(new Set(remainingItems.map(item => item.category)));
            setCategories(uniqueCategories);

            if (activeCategory && !uniqueCategories.includes(activeCategory)) {
                setActiveCategory(null);
            }

            // Re-evaluate colors
            const allRemainingColors = remainingItems.flatMap(item => item.primary_colors || []);
            const uniqueColors = Array.from(new Set(allRemainingColors));
            setColors(uniqueColors);

            if (activeColor && !uniqueColors.includes(activeColor)) {
                setActiveColor(null);
            }

        } catch (error) {
            console.error('Error deleting item:', error);
            alert('Failed to delete item. Try again.');
        }
    };

    const filteredItems = items.filter(item => {
        const matchCategory = activeCategory ? item.category === activeCategory : true;
        const matchColor = activeColor ? (item.primary_colors || []).includes(activeColor) : true;
        return matchCategory && matchColor;
    });

    return (
        <div className="p-4 md:p-10 w-full max-w-7xl mx-auto min-h-screen overflow-x-hidden flex flex-col">
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 pb-4 border-b border-white/10 gap-4">
                <div>
                    <h1 className="text-4xl font-bold text-white tracking-tight flex items-center gap-3">
                        <LayoutGrid className="w-8 h-8 text-indigo-500" />
                        My Wardrobe
                    </h1>
                    <p className="text-gray-400 mt-2">{items.length} items logged</p>
                </div>

                <Link
                    to="/upload"
                    className="group inline-flex items-center justify-center px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl transition-all active:scale-[0.98] shadow-[0_0_15px_rgba(99,102,241,0.3)] w-full md:w-auto"
                >
                    <Plus className="w-5 h-5 mr-2 group-hover:rotate-90 transition-transform duration-300" />
                    Add Item
                </Link>
            </div>

            {loading ? (
                <div className="flex flex-col items-center justify-center h-64">
                    <Loader2 className="w-10 h-10 text-indigo-500 animate-spin mb-4" />
                    <p className="text-gray-400">Loading your wardrobe...</p>
                </div>
            ) : items.length === 0 ? (
                <div className="glass-panel p-12 rounded-3xl text-center flex flex-col items-center justify-center border-dashed border-white/20 h-[50vh]">
                    <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center mb-6 border border-white/10">
                        <Filter className="w-10 h-10 text-gray-500" />
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-2">Your Wardrobe is Empty</h2>
                    <p className="text-gray-400 max-w-md mb-8">
                        You haven't uploaded any items yet. Start building your digital wardrobe to get personalized AI styling suggestions!
                    </p>
                    <Link
                        to="/upload"
                        className="px-8 py-4 bg-white text-black font-semibold rounded-2xl hover:bg-gray-100 transition-colors"
                    >
                        Upload First Item
                    </Link>
                </div>
            ) : (
                <>
                    {/* Filters */}
                    <div className="space-y-4 mb-6 md:mb-8 w-full max-w-[calc(100vw-2rem)] md:max-w-full">
                        {categories.length > 1 && (
                            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide items-center w-full">
                                <span className="text-sm text-gray-400 font-medium mr-2 shrink-0">Category:</span>
                                <button
                                    onClick={() => setActiveCategory(null)}
                                    className={`px-4 py-1.5 rounded-full text-sm whitespace-nowrap transition-all font-medium ${activeCategory === null
                                        ? 'bg-white text-black'
                                        : 'bg-white/10 text-gray-300 hover:bg-white/20'
                                        }`}
                                >
                                    All
                                </button>
                                {categories.map(category => (
                                    <button
                                        key={category}
                                        onClick={() => setActiveCategory(category)}
                                        className={`px-4 py-1.5 rounded-full text-sm whitespace-nowrap capitalize transition-all font-medium ${activeCategory === category
                                            ? 'bg-indigo-500 text-white shadow-[0_0_15px_rgba(99,102,241,0.3)]'
                                            : 'bg-white/10 text-gray-300 hover:bg-white/20'
                                            }`}
                                    >
                                        {category}
                                    </button>
                                ))}
                            </div>
                        )}

                        {colors.length > 0 && (
                            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide items-center w-full">
                                <span className="text-sm text-gray-400 font-medium mr-2 shrink-0">Color:</span>
                                <button
                                    onClick={() => setActiveColor(null)}
                                    className={`px-4 py-1.5 rounded-full text-sm whitespace-nowrap transition-all font-medium ${activeColor === null
                                        ? 'bg-white text-black'
                                        : 'bg-white/10 text-gray-300 hover:bg-white/20'
                                        }`}
                                >
                                    All
                                </button>
                                {colors.map(color => (
                                    <button
                                        key={color}
                                        onClick={() => setActiveColor(color)}
                                        className={`px-4 py-1.5 rounded-full text-sm whitespace-nowrap capitalize transition-all font-medium flex items-center gap-2 ${activeColor === color
                                            ? 'bg-white/20 text-white border border-white/30'
                                            : 'bg-white/5 text-gray-300 hover:bg-white/20 border border-transparent'
                                            }`}
                                    >
                                        <span
                                            className="w-3 h-3 rounded-full border border-white/20 shadow-sm"
                                            style={{ backgroundColor: color }}
                                        ></span>
                                        {color}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Grid */}
                    {filteredItems.length === 0 ? (
                        <div className="glass-panel p-12 rounded-3xl text-center flex flex-col items-center justify-center border-dashed border-white/20 my-8">
                            <h3 className="text-xl font-bold text-white mb-2">No items found</h3>
                            <p className="text-gray-400">
                                You don't have clothes matching these filters. Time to go shopping! 🛍️
                            </p>
                            <button
                                onClick={() => { setActiveCategory(null); setActiveColor(null); }}
                                className="mt-6 px-6 py-2 bg-white/10 text-white hover:bg-white/20 rounded-xl transition-colors font-medium border border-white/10"
                            >
                                Clear Filters
                            </button>
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3 md:gap-6 pb-24 md:pb-0 w-full">
                            {filteredItems.map(item => (
                                <ClothingCard
                                    key={item.id}
                                    item={item}
                                    onDelete={handleDeleteItem}
                                />
                            ))}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
