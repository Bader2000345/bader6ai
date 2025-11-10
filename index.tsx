import React, { useState, useCallback, useMemo, ChangeEvent } from 'react';
import ReactDOM from 'react-dom/client';
import { GoogleGenAI, Modality } from "@google/genai";

// --- المحتوى من types.ts ---
interface Enhancements {
  lighting: number;
  color: number;
  sharpness: number;
  blur: number;
}

// --- المحتوى من services/geminiService.ts ---
const getMimeType = (fileName: string): string | null => {
  const extension = fileName.split('.').pop()?.toLowerCase();
  switch (extension) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    default:
      return null;
  }
};

const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]);
    };
    reader.onerror = (error) => reject(error);
  });
};

const getEnhancementPrompt = (enhancements: Enhancements): string => {
    const prompts: string[] = [];
    const { lighting, color, sharpness, blur } = enhancements;

    const mapBalanceValue = (value: number): string => {
        if (value >= 91) return "drastically increase";
        if (value >= 71) return "increase";
        if (value >= 51) return "slightly increase";
        if (value <= 9) return "drastically decrease";
        if (value <= 30) return "decrease";
        if (value <= 49) return "slightly decrease";
        return ""; // Neutral (50)
    };
    
    const mapEffectValue = (value: number): string => {
        if (value >= 81) return "a heavy";
        if (value >= 61) return "a strong";
        if (value >= 41) return "a moderate";
        if (value >= 21) return "a noticeable";
        if (value >= 1) return "a slight";
        return ""; // Neutral (0)
    };

    const lightingDesc = mapBalanceValue(lighting);
    if (lightingDesc) prompts.push(`${lightingDesc} the lighting and contrast`);

    const colorDesc = mapBalanceValue(color);
    if (colorDesc) prompts.push(`${colorDesc} the color saturation`);

    const sharpnessDesc = mapBalanceValue(sharpness);
    if (sharpnessDesc) prompts.push(`${sharpnessDesc} the sharpness`);
    
    const blurDesc = mapEffectValue(blur);
    if (blurDesc) prompts.push(`apply ${blurDesc} blur`);

    return prompts.join(', ');
};

const enhanceImage = async (
  imageFile: File,
  enhancements: Enhancements,
  activeFilter: string | null
): Promise<string> => {
  if (!process.env.API_KEY) {
    throw new Error("API key not found. Please set the API_KEY environment variable.");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const base64ImageData = await fileToBase64(imageFile);
  const mimeType = getMimeType(imageFile.name);

  if (!mimeType) {
    throw new Error("Unsupported image format. Please use JPG, PNG, or WebP.");
  }
  
  let prompt: string;

  if (activeFilter) {
    if (activeFilter === 'auto') {
        prompt = "Automatically enhance this photo. Adjust lighting, color, and sharpness for a balanced and professional look. Do not apply stylistic filters.";
    } else {
        prompt = `Apply a professional-looking ${activeFilter} filter to this image.`;
    }
  } else {
    const manualPrompt = getEnhancementPrompt(enhancements);
    const allDefault = enhancements.lighting === 50 && enhancements.color === 50 && enhancements.sharpness === 50 && enhancements.blur === 0;
    
    if (allDefault) {
        throw new Error("الرجاء تحريك أحد أشرطة التمرير على الأقل لتطبيق تعديل يدوي.");
    }
    prompt = `Apply the following manual adjustments to this image: ${manualPrompt}. Make the result look natural and professional.`;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          { inlineData: { data: base64ImageData, mimeType: mimeType } },
          { text: prompt }
        ]
      },
      config: {
        responseModalities: [Modality.IMAGE],
      },
    });

    for (const part of response.candidates[0].content.parts) {
      if (part.inlineData) {
        const base64ImageBytes: string = part.inlineData.data;
        const resultMimeType = part.inlineData.mimeType;
        const imageUrl = `data:${resultMimeType};base64,${base64ImageBytes}`;
        return imageUrl;
      }
    }
    throw new Error("No image was generated in the response.");
  } catch (error) {
    console.error("Error calling Gemini API:", error);
    throw new Error("فشل تحسين الصورة. ربما رفض النموذج الطلب.");
  }
};


// --- المحتوى من App.tsx ---
const UploadIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
  </svg>
);

const DownloadIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3" />
    </svg>
);

const ResetIcon: React.FC<{ className?: string }> = ({ className }) => (
    <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 11.664 0M2.985 19.644a8.25 8.25 0 0 1 11.664 0m0 0a8.25 8.25 0 0 1-11.664 0m11.664 0-3.181-3.183" />
    </svg>
);

interface ImageDisplayProps {
  title: string;
  imageUrl: string | null;
  isLoading?: boolean;
}

const ImageDisplay: React.FC<ImageDisplayProps> = ({ title, imageUrl, isLoading = false }) => (
  <div className="bg-dark-card rounded-lg p-4 flex flex-col items-center justify-center w-full h-full min-h-[30vh] md:min-h-[40vh] border-2 border-dashed border-dark-border relative overflow-hidden">
    <h2 className="absolute top-4 right-4 bg-dark-bg/70 px-3 py-1 rounded-full text-sm font-semibold text-light-text">{title}</h2>
    {isLoading && (
      <div className="absolute inset-0 bg-dark-bg/80 flex flex-col items-center justify-center z-10">
        <svg className="animate-spin h-10 w-10 text-brand-primary" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
        <p className="mt-4 text-medium-text">...جاري التحسين</p>
      </div>
    )}
    {imageUrl ? (
      <img src={imageUrl} alt={title} className="max-w-full max-h-full object-contain rounded-md" />
    ) : (
      !isLoading && <p className="text-medium-text">سيتم عرض الصورة هنا</p>
    )}
  </div>
);

interface EnhancementControlsProps {
    enhancements: Enhancements;
    onEnhancementChange: (enhancement: keyof Enhancements, value: number) => void;
    onEnhance: () => void;
    onDownload: () => void;
    onReset: () => void;
    isLoading: boolean;
    hasOriginal: boolean;
    hasEnhanced: boolean;
    activeFilter: string | null;
}

const EnhancementControls: React.FC<EnhancementControlsProps> = ({
    enhancements,
    onEnhancementChange,
    onEnhance,
    onDownload,
    onReset,
    isLoading,
    hasOriginal,
    hasEnhanced,
    activeFilter
}) => {
    const enhancementOptions: { key: keyof Enhancements; label: string, min: number, max: number, neutral: number }[] = [
        { key: 'lighting', label: 'الإضاءة', min: 0, max: 100, neutral: 50 },
        { key: 'color', label: 'الألوان', min: 0, max: 100, neutral: 50 },
        { key: 'sharpness', label: 'الحدة', min: 0, max: 100, neutral: 50 },
        { key: 'blur', label: 'الضبابية', min: 0, max: 100, neutral: 0 },
    ];
    
    const canEnhance = hasOriginal && !isLoading && !activeFilter;

    return (
        <div className="sticky bottom-0 w-full bg-dark-bg/80 backdrop-blur-sm border-t border-dark-border p-4 z-20">
            <div className="max-w-5xl mx-auto flex flex-col xl:flex-row items-center justify-between gap-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-2 w-full">
                    {enhancementOptions.map(({ key, label, min, max }) => (
                        <div key={key} className="flex flex-col">
                            <label htmlFor={key} className="flex justify-between items-center text-sm font-medium text-light-text mb-1">
                                <span>{label}</span>
                                <span className="text-brand-primary font-bold">{enhancements[key]}</span>
                            </label>
                            <input
                                id={key}
                                type="range"
                                min={min}
                                max={max}
                                value={enhancements[key]}
                                onChange={(e) => onEnhancementChange(key, parseInt(e.target.value))}
                                className="w-full h-2 bg-dark-card rounded-lg appearance-none cursor-pointer"
                                style={{'--thumb-color': '#4f46e5'} as React.CSSProperties}
                                disabled={!!activeFilter}
                            />
                        </div>
                    ))}
                </div>
                <div className="flex items-center gap-3 flex-shrink-0 mt-4 xl:mt-0">
                    {hasEnhanced && (
                         <button
                            onClick={onReset}
                            title="إعادة تعيين كل التعديلات"
                            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-gray-600 text-white font-bold rounded-lg shadow-lg hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-opacity-50 transition-all duration-300 transform hover:scale-105"
                        >
                            <ResetIcon className="w-5 h-5"/>
                        </button>
                    )}
                     {hasEnhanced ? (
                        <button
                            onClick={onDownload}
                            className="flex items-center justify-center gap-2 px-5 py-2.5 bg-green-600 text-white font-bold rounded-lg shadow-lg hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-opacity-50 transition-all duration-300 transform hover:scale-105"
                        >
                            <DownloadIcon className="w-5 h-5"/>
                            تحميل
                        </button>
                    ) : null}
                    <button
                        onClick={onEnhance}
                        disabled={!canEnhance}
                        title={activeFilter ? 'لا يمكن تطبيق تعديلات يدوية مع وجود فلتر نشط' : ''}
                        className={`px-5 py-2.5 font-bold rounded-lg shadow-lg transition-all duration-300 transform hover:scale-105 text-white w-48 text-center ${
                            canEnhance
                                ? 'bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary/90 hover:to-brand-secondary/90'
                                : 'bg-gray-600 cursor-not-allowed opacity-50'
                        }`}
                    >
                        {isLoading ? '...جاري التحسين' : 'تطبيق التعديلات'}
                    </button>
                </div>
            </div>
        </div>
    );
};

const FILTERS = [
    { id: 'Vivid', name: 'حيوي' },
    { id: 'Cinematic', name: 'سينمائي' },
    { id: 'Sepia', name: 'بني داكن' },
    { id: 'Black and White', name: 'أبيض وأسود' },
    { id: 'Cool Tone', name: 'بارد' },
    { id: 'Warm Tone', name: 'دافئ' },
];

const defaultEnhancements: Enhancements = {
    lighting: 50,
    color: 50,
    sharpness: 50,
    blur: 0,
};

async function urlToFile(url: string, filename: string, mimeType: string): Promise<File> {
    const res = await fetch(url);
    const buf = await res.arrayBuffer();
    return new File([buf], filename, { type: mimeType });
}

function App() {
  const [originalImageFile, setOriginalImageFile] = useState<File | null>(null);
  const [imageToEdit, setImageToEdit] = useState<File | null>(null);
  const [originalImageUrl, setOriginalImageUrl] = useState<string | null>(null);
  const [enhancedImageUrl, setEnhancedImageUrl] = useState<string | null>(null);
  const [enhancements, setEnhancements] = useState<Enhancements>(defaultEnhancements);
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleImageUpload = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setOriginalImageFile(file);
      setImageToEdit(file);
      setOriginalImageUrl(URL.createObjectURL(file));
      setEnhancedImageUrl(null);
      setError(null);
      setEnhancements(defaultEnhancements);
      setActiveFilter(null);
    }
  }, []);

  const handleEnhancementChange = useCallback((enhancement: keyof Enhancements, value: number) => {
    setEnhancements(prev => ({ ...prev, [enhancement]: value }));
    setActiveFilter(null);
  }, []);
  
  const runEnhancement = useCallback(async (enhancementsToApply: Enhancements, filterToApply: string | null) => {
    if (!imageToEdit || !originalImageFile) {
      setError('الرجاء تحميل صورة أولاً.');
      return;
    }
    
    setIsLoading(true);
    setError(null);

    try {
      const resultUrl = await enhanceImage(imageToEdit, enhancementsToApply, filterToApply);
      setEnhancedImageUrl(resultUrl);
      
      const newFile = await urlToFile(resultUrl, originalImageFile.name, imageToEdit.type);
      setImageToEdit(newFile);
    } catch (err: any) {
      setError(err.message || 'حدث خطأ غير متوقع. الرجاء المحاولة مرة أخرى.');
    } finally {
      setIsLoading(false);
    }
  }, [imageToEdit, originalImageFile]);

  const handleAutoEnhance = useCallback(() => {
    setActiveFilter('auto');
    runEnhancement(defaultEnhancements, 'auto');
  }, [runEnhancement]);

  const handleApplyFilter = useCallback((filterId: string) => {
      setActiveFilter(filterId);
      runEnhancement(defaultEnhancements, filterId);
  }, [runEnhancement]);

  const handleManualEnhance = useCallback(() => {
      setActiveFilter(null);
      runEnhancement(enhancements, null);
  }, [runEnhancement, enhancements]);

  const handleDownload = useCallback(() => {
    if (enhancedImageUrl) {
        const link = document.createElement('a');
        link.href = enhancedImageUrl;
        link.download = `enhanced-${originalImageFile?.name || 'image.png'}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
  }, [enhancedImageUrl, originalImageFile]);
  
  const handleReset = useCallback(() => {
    if (originalImageFile) {
        setImageToEdit(originalImageFile);
        setEnhancedImageUrl(null);
        setEnhancements(defaultEnhancements);
        setActiveFilter(null);
        setError(null);
    }
  }, [originalImageFile]);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const Uploader = useMemo(() => (
    <div 
      className="bg-dark-card rounded-lg p-8 flex flex-col items-center justify-center w-full h-full min-h-[30vh] md:min-h-[40vh] border-2 border-dashed border-dark-border cursor-pointer hover:border-brand-primary transition-colors"
      onClick={() => fileInputRef.current?.click()}
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleImageUpload}
        accept="image/png, image/jpeg, image/webp"
        className="hidden"
      />
      <UploadIcon className="w-16 h-16 text-medium-text mb-4" />
      <h3 className="text-xl font-bold text-light-text">انقر هنا أو اسحب وأفلت صورة</h3>
      <p className="text-medium-text mt-2">يدعم صيغ PNG, JPG, WEBP</p>
    </div>
  ), [handleImageUpload]);

  return (
    <div className="min-h-screen bg-dark-bg text-light-text font-sans flex flex-col">
      <header className="py-6 px-4 text-center">
        <h1 className="text-4xl md:text-5xl font-extrabold bg-gradient-to-r from-brand-primary to-brand-secondary text-transparent bg-clip-text">
          محسن الصور بالذكاء الاصطناعي
        </h1>
        <p className="mt-2 text-lg text-medium-text max-w-2xl mx-auto">
          ابدأ بالتحسين التلقائي، ثم أضف لمستك الخاصة بالفلاتر والتعديلات اليدوية
        </p>
      </header>
      
      <main className="flex-grow container mx-auto px-4 py-8">
        {error && (
            <div className="bg-red-500/20 border border-red-500 text-red-300 px-4 py-3 rounded-lg relative mb-6" role="alert">
                <strong className="font-bold">خطأ: </strong>
                <span className="block sm:inline">{error}</span>
            </div>
        )}
        
        <div className="mb-8 flex flex-col items-center gap-6">
            <button
              onClick={handleAutoEnhance}
              disabled={isLoading || !originalImageFile}
              className="px-8 py-3 text-lg font-bold rounded-lg shadow-lg transition-all duration-300 transform hover:scale-105 text-white bg-gradient-to-r from-brand-primary to-brand-secondary hover:from-brand-primary/90 hover:to-brand-secondary/90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              ✨ تحسين تلقائي
            </button>

            <div className="w-full">
                <div className="relative flex py-2 items-center">
                    <div className="flex-grow border-t border-dark-border"></div>
                    <span className="flex-shrink mx-4 text-medium-text">أو أضف لمسة فنية</span>
                    <div className="flex-grow border-t border-dark-border"></div>
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
                {FILTERS.map(filter => (
                    <button 
                        key={filter.id}
                        onClick={() => handleApplyFilter(filter.id)}
                        disabled={isLoading || !originalImageFile}
                        className={`px-5 py-2 text-sm font-semibold rounded-full transition-all duration-300 transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed ${
                            activeFilter === filter.id 
                                ? 'bg-brand-primary text-white shadow-lg' 
                                : 'bg-dark-card hover:bg-dark-border text-medium-text'
                        }`}
                    >
                        {filter.name}
                    </button>
                ))}
            </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
          {originalImageUrl ? <ImageDisplay title="قبل" imageUrl={originalImageUrl} /> : Uploader}
          <ImageDisplay title="بعد" imageUrl={enhancedImageUrl} isLoading={isLoading} />
        </div>
      </main>

      <EnhancementControls 
        enhancements={enhancements}
        onEnhancementChange={handleEnhancementChange}
        onEnhance={handleManualEnhance}
        onDownload={handleDownload}
        onReset={handleReset}
        isLoading={isLoading}
        hasOriginal={!!originalImageFile}
        hasEnhanced={!!enhancedImageUrl}
        activeFilter={activeFilter}
      />
    </div>
  );
}

// --- منطق التشغيل الأصلي من index.tsx ---
const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
