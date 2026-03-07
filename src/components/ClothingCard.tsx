import { useState } from 'react';
import { Trash2, Loader2, Tag } from 'lucide-react';

export interface ClothingItem {
    id: string;
    image_path: string;
    category: string;
    primary_colors: string[];
    style_tags: string[];
    signed_url?: string;
}

interface ClothingCardProps {
    item: ClothingItem;
    onDelete: (id: string, imagePath: string) => void;
}

export default function ClothingCard({ item, onDelete }: ClothingCardProps) {
    const [isDeleting, setIsDeleting] = useState(false);

    const handleDelete = async () => {
        if (window.confirm('Are you sure you want to delete this item?')) {
            setIsDeleting(true);
            await onDelete(item.id, item.image_path);
        }
    };

    return (
        <div className="glass-panel group relative rounded-3xl overflow-hidden hover:shadow-indigo-500/20 transition-all duration-300 transform hover:-translate-y-1">
            <div className="aspect-[4/5] bg-black/40 relative flex items-center justify-center overflow-hidden">
                {item.signed_url ? (
                    <img
                        src={item.signed_url}
                        alt={item.category}
                        className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition-opacity duration-300 group-hover:scale-105"
                        loading="lazy"
                    />
                ) : (
                    <div className="text-gray-500 text-sm">Image failed to load</div>
                )}

                {/* Delete Button overlay */}
                <button
                    onClick={handleDelete}
                    disabled={isDeleting}
                    className="absolute top-4 right-4 bg-black/50 hover:bg-red-500 text-white p-2.5 rounded-xl backdrop-blur-md opacity-0 group-hover:opacity-100 transition-all duration-200 transform translate-y-2 group-hover:translate-y-0"
                    aria-label="Delete item"
                >
                    {isDeleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                </button>
            </div>

            {/* Content Container */}
            <div className="p-3 md:p-5">
                <h3 className="text-sm md:text-xl font-bold text-white capitalize mb-1 flex items-center justify-between">
                    <span className="truncate pr-2">{item.category}</span>
                    {item.primary_colors && item.primary_colors.length > 0 && (
                        <div className="flex gap-1 shrink-0">
                            {item.primary_colors.slice(0, 2).map((color, idx) => (
                                <span
                                    key={idx}
                                    className="w-2.5 md:w-3 h-2.5 md:h-3 rounded-full border border-white/20 shadow-sm"
                                    style={{ backgroundColor: color.toLowerCase() }}
                                    title={color}
                                />
                            ))}
                        </div>
                    )}
                </h3>

                <div className="flex flex-wrap gap-1 md:gap-2 mt-2 md:mt-3">
                    {item.style_tags?.slice(0, 2).map((tag, idx) => (
                        <span
                            key={idx}
                            className="px-1.5 md:px-2.5 py-0.5 md:py-1 text-[10px] md:text-xs font-medium bg-white/10 text-gray-300 rounded-lg flex items-center"
                        >
                            <Tag className="w-2.5 md:w-3 h-2.5 md:h-3 mr-1 opacity-50 hidden md:block" />
                            {tag}
                        </span>
                    ))}
                </div>
            </div>
        </div>
    );
}
