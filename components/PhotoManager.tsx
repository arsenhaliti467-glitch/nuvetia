import React, { useState, useEffect, useCallback, useRef } from 'react';
import { 
  ProductImage, 
  addProductImage, 
  getProductImages, 
  removeProductImage, 
  setPrimaryImage,
  updateProductImage 
} from '../lib/products';
import { 
  importImageFromUrl, 
  bulkImportImages, 
  quickImportFromUrl,
  validateImageUrl
} from '../lib/image-import';

interface PhotoManagerProps {
  productId: string;
  onPrimaryImageChange?: (imageUrl: string) => void;
}

export const PhotoManager: React.FC<PhotoManagerProps> = ({ productId, onPrimaryImageChange }) => {
  // State for images
  const [images, setImages] = useState<ProductImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Upload state
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [altText, setAltText] = useState('');
  
  // Drag state
  const [isDragging, setIsDragging] = useState(false);
  
  // Delete confirmation state
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  
  // Edit alt text state
  const [editingAltTextId, setEditingAltTextId] = useState<string | null>(null);
  const [editingAltTextValue, setEditingAltTextValue] = useState('');
  const [savingAltText, setSavingAltText] = useState(false);
  
  // File input ref
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // URL import state
  const [activeTab, setActiveTab] = useState<'file' | 'url'>('file');
  const [urlInput, setUrlInput] = useState('');
  const [urlAltText, setUrlAltText] = useState('');
  const [urlImporting, setUrlImporting] = useState(false);
  const [urlImportError, setUrlImportError] = useState<string | null>(null);
  const [urlImportSuccess, setUrlImportSuccess] = useState<string | null>(null);
  const [multipleUrls, setMultipleUrls] = useState('');
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkImportResult, setBulkImportResult] = useState<{
    successful: number;
    failed: number;
    errors: Array<{ url: string; error: string }>;
  } | null>(null);
  const [validatingUrl, setValidatingUrl] = useState(false);
  const [urlValidation, setUrlValidation] = useState<{
    valid: boolean;
    accessible: boolean;
    contentType?: string;
    fileSize?: number;
    error?: string;
  } | null>(null);

  // Load images on mount
  const loadImages = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await getProductImages(productId);
      setImages(data);
    } catch (err: any) {
      console.error('Error loading images:', err);
      setError('Failed to load images');
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    loadImages();
  }, [loadImages]);

  // Validate file
  const validateFile = (file: File): string | null => {
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!validTypes.includes(file.type)) {
      return 'Formati i imazhit nuk është i mbështetur. Ju lutem ngarkoni JPG, PNG ose WebP.';
    }
    if (file.size > 5 * 1024 * 1024) {
      return 'Imazhi është shumë i madh. Maksimumi është 5MB.';
    }
    return null;
  };

  // Handle file selection
  const handleFileSelect = (file: File) => {
    const validationError = validateFile(file);
    if (validationError) {
      setUploadError(validationError);
      return;
    }
    
    setSelectedFile(file);
    setUploadError(null);
    
    // Create preview
    const reader = new FileReader();
    reader.onload = (e) => {
      setPreviewUrl(e.target?.result as string);
    };
    reader.readAsDataURL(file);
    
    // Set default alt text from filename
    const defaultAlt = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ');
    setAltText(defaultAlt);
  };

  // Handle file input change
  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  // Handle drag events
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  // Upload image
  const handleUpload = async () => {
    if (!selectedFile) return;
    
    try {
      setUploading(true);
      setUploadError(null);
      
      // If this is the first image, make it primary
      const isPrimary = images.length === 0;
      
      const newImage = await addProductImage(productId, selectedFile, {
        alt_text: altText || undefined,
        is_primary: isPrimary
      });
      
      setImages(prev => [...prev, newImage]);
      
      // Notify parent of primary image change
      if (isPrimary && onPrimaryImageChange) {
        onPrimaryImageChange(newImage.image_url);
      }
      
      // Reset form
      setSelectedFile(null);
      setPreviewUrl(null);
      setAltText('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      
    } catch (err: any) {
      console.error('Error uploading image:', err);
      
      // Check if this is a bucket-related error
      const message = err.message || '';
      if (message.includes('bucket') || message.includes('Storage bucket')) {
        setUploadError(
          'Storage bucket is not configured. Please contact your administrator to create the "products" storage bucket ' +
          'via Supabase Dashboard → Storage → New Bucket. The bucket must be public with RLS policies enabled.'
        );
      } else if (message.includes('not found') || message.includes('does not exist')) {
        setUploadError(
          'Storage configuration error. Please contact your administrator to set up the storage bucket properly.'
        );
      } else {
        setUploadError(err.message || 'Failed to upload image');
      }
    } finally {
      setUploading(false);
    }
  };

  // Cancel upload preview
  const cancelPreview = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    setAltText('');
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };
  
  // Handle URL validation
  const handleUrlInputChange = async (url: string) => {
    setUrlInput(url);
    setUrlImportError(null);
    setUrlImportSuccess(null);
    
    if (!url.trim()) {
      setUrlValidation(null);
      return;
    }
    
    setValidatingUrl(true);
    const validation = await validateImageUrl(url);
    setUrlValidation(validation);
    setValidatingUrl(false);
  };
  
  // Import single image from URL
  const handleUrlImport = async () => {
    if (!urlInput.trim()) return;
    
    try {
      setUrlImporting(true);
      setUrlImportError(null);
      setUrlImportSuccess(null);
      
      const image = await importImageFromUrl(urlInput.trim(), productId, {
        altText: urlAltText || undefined,
      });
      
      setImages(prev => [...prev, image]);
      setUrlImportSuccess('Imazhi u importua me sukses!');
      
      // Reset form
      setUrlInput('');
      setUrlAltText('');
      setUrlValidation(null);
      
      // Notify parent if first image
      if (images.length === 0 && onPrimaryImageChange) {
        onPrimaryImageChange(image.image_url);
      }
    } catch (err: any) {
      console.error('Error importing image from URL:', err);
      setUrlImportError(err.message || 'Dështoi të importojë imazhin');
    } finally {
      setUrlImporting(false);
    }
  };
  
  // Import multiple images from URLs
  const handleBulkImport = async () => {
    const urls = multipleUrls.split('\n').map(u => u.trim()).filter(u => u);
    
    if (urls.length === 0) return;
    
    try {
      setBulkImporting(true);
      setBulkImportResult(null);
      
      const result = await bulkImportImages(urls, productId);
      
      setBulkImportResult({
        successful: result.successful,
        failed: result.failed,
        errors: result.errors,
      });
      
      // Add successfully imported images to state
      if (result.images.length > 0) {
        setImages(prev => [...prev, ...result.images]);
        
        // If first image and parent callback exists
        if (images.length === 0 && result.images.length > 0 && onPrimaryImageChange) {
          onPrimaryImageChange(result.images[0].image_url);
        }
      }
      
      // Clear input on success
      if (result.failed === 0) {
        setMultipleUrls('');
      }
    } catch (err: any) {
      console.error('Error in bulk import:', err);
      setBulkImportResult({
        successful: 0,
        failed: urls.length,
        errors: urls.map(url => ({ url, error: err.message || 'Gabim i panjohur' })),
      });
    } finally {
      setBulkImporting(false);
    }
  };
  
  // Clear bulk import results
  const clearBulkResults = () => {
    setBulkImportResult(null);
  };
  
  // Handle quick paste URL
  const handlePaste = async (e: React.ClipboardEvent) => {
    const pastedText = e.clipboardData.getData('text');
    if (pastedText && (pastedText.startsWith('http://') || pastedText.startsWith('https://'))) {
      setUrlInput(pastedText);
      await handleUrlInputChange(pastedText);
    }
  };

  // Set primary image
  const handleSetPrimary = async (imageId: string) => {
    try {
      const updatedImage = await setPrimaryImage(imageId);
      
      // Update local state
      setImages(prev => prev.map(img => ({
        ...img,
        is_primary: img.id === imageId
      })));
      
      // Notify parent
      if (onPrimaryImageChange) {
        onPrimaryImageChange(updatedImage.image_url);
      }
      
    } catch (err: any) {
      console.error('Error setting primary image:', err);
      setError('Failed to set primary image');
    }
  };

  // Delete image
  const handleDelete = async (imageId: string) => {
    try {
      setDeleting(true);
      
      // Get the image being deleted
      const imageToDelete = images.find(img => img.id === imageId);
      const wasPrimary = imageToDelete?.is_primary;
      
      await removeProductImage(imageId);
      
      // Update local state
      const newImages = images.filter(img => img.id !== imageId);
      
      // If deleted image was primary, set the first remaining as primary
      if (wasPrimary && newImages.length > 0) {
        const newPrimary = await setPrimaryImage(newImages[0].id);
        newImages[0] = { ...newImages[0], is_primary: true };
        
        if (onPrimaryImageChange) {
          onPrimaryImageChange(newPrimary.image_url);
        }
      } else if (newImages.length === 0 && onPrimaryImageChange) {
        // No images left
        onPrimaryImageChange('');
      }
      
      setImages(newImages);
      setDeleteConfirmId(null);
      
    } catch (err: any) {
      console.error('Error deleting image:', err);
      setError('Failed to delete image');
    } finally {
      setDeleting(false);
    }
  };

  // Start editing alt text
  const startEditAltText = (image: ProductImage) => {
    setEditingAltTextId(image.id);
    setEditingAltTextValue(image.alt_text || '');
  };

  // Save alt text
  const saveAltText = async (imageId: string) => {
    try {
      setSavingAltText(true);
      
      const updatedImage = await updateProductImage(imageId, {
        alt_text: editingAltTextValue
      });
      
      setImages(prev => prev.map(img => 
        img.id === imageId ? { ...img, alt_text: updatedImage.alt_text } : img
      ));
      
      setEditingAltTextId(null);
      setEditingAltTextValue('');
      
    } catch (err: any) {
      console.error('Error updating alt text:', err);
      setError('Failed to update alt text');
    } finally {
      setSavingAltText(false);
    }
  };

  // Cancel editing alt text
  const cancelEditAltText = () => {
    setEditingAltTextId(null);
    setEditingAltTextValue('');
  };

  // Loading state
  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Error messages */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-center gap-2">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>{error}</span>
          <button onClick={() => setError(null)} className="ml-auto">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      {/* Upload area */}
      <div className="border-2 border-dashed rounded-lg p-4">
        {/* Tab navigation */}
        <div className="flex gap-2 mb-4">
          <button
            type="button"
            onClick={() => setActiveTab('file')}
            className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors flex items-center gap-2 ${
              activeTab === 'file'
                ? 'bg-primary text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            Skedar
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('url')}
            className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors flex items-center gap-2 ${
              activeTab === 'url'
                ? 'bg-primary text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
            </svg>
            URL
          </button>
        </div>

        {/* File Upload Tab */}
        {activeTab === 'file' && (
          <div
            className={`transition-colors ${
              isDragging ? 'border-primary bg-primary/5' : ''
            }`}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            {!previewUrl ? (
              <div className="text-center">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileInputChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-4 flex flex-col items-center gap-2 text-slate-500 hover:text-primary transition-colors"
                >
                  <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <span className="font-medium">Kliko ose tërhiq imazhin këtu</span>
                  <span className="text-xs text-slate-400">JPG, PNG, WebP (max 5MB)</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Preview */}
                <div className="flex items-start gap-4">
                  <img
                    src={previewUrl}
                    alt="Preview"
                    className="w-24 h-24 rounded-lg object-cover border border-slate-200"
                  />
                  <div className="flex-1 space-y-2">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Alt Text (opsional)
                      </label>
                      <input
                        type="text"
                        value={altText}
                        onChange={(e) => setAltText(e.target.value)}
                        placeholder="Përshkrim i imazhit..."
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-sm"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleUpload}
                        disabled={uploading}
                        className="px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                      >
                        {uploading ? (
                          <>
                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            Duke ngarkuar...
                          </>
                        ) : (
                          <>
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                            </svg>
                            Ngarko
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={cancelPreview}
                        disabled={uploading}
                        className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors font-medium text-sm disabled:opacity-50"
                      >
                        Anulo
                      </button>
                    </div>
                  </div>
                </div>
                
                {/* Upload error */}
                {uploadError && (
                  <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm flex items-center gap-2">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    {uploadError}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* URL Import Tab */}
        {activeTab === 'url' && (
          <div className="space-y-4">
            {/* Single URL import */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Importo nga URL (një imazh)
              </label>
              <input
                type="url"
                value={urlInput}
                onChange={(e) => handleUrlInputChange(e.target.value)}
                onPaste={handlePaste}
                placeholder="https://example.com/image.jpg"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-sm"
              />
              
              {/* URL validation status */}
              {validatingUrl && (
                <div className="flex items-center gap-2 mt-2 text-sm text-slate-500">
                  <div className="w-4 h-4 border-2 border-slate-300 border-t-primary rounded-full animate-spin" />
                  Duke validuar URL-në...
                </div>
              )}
              
              {urlValidation && urlValidation.valid && (
                <div className="flex items-center gap-2 mt-2 text-sm text-green-600">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  URL e vlefshme - {urlValidation.contentType} - {urlValidation.fileSize ? `${(urlValidation.fileSize / 1024).toFixed(1)} KB` : ''}
                </div>
              )}
              
              {urlValidation && !urlValidation.valid && urlValidation.error && (
                <div className="flex items-center gap-2 mt-2 text-sm text-red-600">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                  {urlValidation.error}
                </div>
              )}
              
              {/* Alt text for URL import */}
              <input
                type="text"
                value={urlAltText}
                onChange={(e) => setUrlAltText(e.target.value)}
                placeholder="Alt Text (opsional)"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-sm mt-2"
              />
              
              {/* Import button */}
              <button
                type="button"
                onClick={handleUrlImport}
                disabled={!urlInput.trim() || urlImporting || (urlValidation && !urlValidation.valid)}
                className="w-full mt-3 px-4 py-2 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {urlImporting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Duke importuar...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                    </svg>
                    Importo Imazhin
                  </>
                )}
              </button>
              
              {/* URL import success */}
              {urlImportSuccess && (
                <div className="bg-green-50 border border-green-200 text-green-700 px-3 py-2 rounded-lg text-sm flex items-center gap-2 mt-3">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  {urlImportSuccess}
                </div>
              )}
              
              {/* URL import error */}
              {urlImportError && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm flex items-center gap-2 mt-3">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  {urlImportError}
                </div>
              )}
            </div>

            {/* Divider */}
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-white text-slate-500">ose</span>
              </div>
            </div>

            {/* Bulk URL import */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Importo nga URL (shumë imazhe)
              </label>
              <textarea
                value={multipleUrls}
                onChange={(e) => setMultipleUrls(e.target.value)}
                placeholder="https://example.com/image1.jpg
https://example.com/image2.jpg
https://example.com/image3.jpg"
                rows={4}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all text-sm resize-none"
              />
              <p className="text-xs text-slate-400 mt-1">
                Ngjisni shumë URL në rreshta të veçantë (max 20 URL)
              </p>
              
              <button
                type="button"
                onClick={handleBulkImport}
                disabled={!multipleUrls.trim() || bulkImporting}
                className="w-full mt-3 px-4 py-2 bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors font-medium text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {bulkImporting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Duke importuar {multipleUrls.split('\n').filter(u => u.trim()).length} imazhe...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                    Importo Të Gjitha
                  </>
                )}
              </button>
              
              {/* Bulk import results */}
              {bulkImportResult && (
                <div className="mt-4 p-3 rounded-lg border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-sm">Rezultati i Importimit</span>
                    <button
                      type="button"
                      onClick={clearBulkResults}
                      className="text-slate-400 hover:text-slate-600"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                  <div className="space-y-1 text-sm">
                    <div className="flex items-center gap-2 text-green-600">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                      {bulkImportResult.successful} të suksesshëm
                    </div>
                    {bulkImportResult.failed > 0 && (
                      <div className="flex items-center gap-2 text-red-600">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                        {bulkImportResult.failed} dështuar
                      </div>
                    )}
                    {bulkImportResult.errors.length > 0 && (
                      <div className="mt-2 text-xs text-slate-500 max-h-24 overflow-y-auto">
                        {bulkImportResult.errors.slice(0, 3).map((err, i) => (
                          <div key={i} className="truncate">
                            {err.url}: {err.error}
                          </div>
                        ))}
                        {bulkImportResult.errors.length > 3 && (
                          <div className="text-slate-400">
                            + {bulkImportResult.errors.length - 3} më shumë gabime
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Image gallery */}
      {images.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {images.map((image) => (
            <div
              key={image.id}
              className={`relative group rounded-lg overflow-hidden border-2 transition-all ${
                image.is_primary ? 'border-primary ring-2 ring-primary/20' : 'border-slate-200 hover:border-slate-300'
              }`}
            >
              {/* Image */}
              <img
                src={image.image_url}
                alt={image.alt_text || 'Product image'}
                className="w-full aspect-square object-cover"
              />
              
              {/* Primary badge */}
              {image.is_primary && (
                <div className="absolute top-2 left-2 bg-primary text-white text-xs px-2 py-1 rounded-full font-medium">
                  Kryesor
                </div>
              )}
              
              {/* Actions overlay */}
              <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                {/* Set primary button */}
                {!image.is_primary && (
                  <button
                    type="button"
                    onClick={() => handleSetPrimary(image.id)}
                    className="p-2 bg-white rounded-full text-slate-700 hover:bg-primary hover:text-white transition-colors"
                    title="Vendos si kryesor"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                    </svg>
                  </button>
                )}
                
                {/* Edit alt text button */}
                <button
                  type="button"
                  onClick={() => startEditAltText(image)}
                  className="p-2 bg-white rounded-full text-slate-700 hover:bg-primary hover:text-white transition-colors"
                  title="Ndrysho alt text"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                </button>
                
                {/* Delete button */}
                <button
                  type="button"
                  onClick={() => setDeleteConfirmId(image.id)}
                  className="p-2 bg-white rounded-full text-slate-700 hover:bg-red-500 hover:text-white transition-colors"
                  title="Fshi imazhin"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                </button>
              </div>
              
              {/* Alt text display */}
              {image.alt_text && (
                <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-xs p-2 truncate">
                  {image.alt_text}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-8 text-slate-500">
          <svg className="w-12 h-12 mx-auto mb-2 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <p>Nuk ka imazhe ende</p>
          <p className="text-sm text-slate-400">Ngarko imazhin e parë më lart</p>
        </div>
      )}

      {/* Alt text edit modal */}
      {editingAltTextId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full">
            <div className="p-6">
              <h3 className="text-lg font-semibold text-slate-900 mb-4">Ndrysho Alt Text</h3>
              <input
                type="text"
                value={editingAltTextValue}
                onChange={(e) => setEditingAltTextValue(e.target.value)}
                placeholder="Përshkrim i imazhit..."
                className="w-full px-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                autoFocus
              />
              <p className="text-xs text-slate-400 mt-2">
                Alt text ndihmon me aksesueshmërinë dhe SEO
              </p>
              <div className="flex justify-end gap-3 mt-6">
                <button
                  type="button"
                  onClick={cancelEditAltText}
                  className="px-4 py-2.5 text-slate-700 hover:bg-slate-100 rounded-lg transition-colors font-medium"
                >
                  Anulo
                </button>
                <button
                  type="button"
                  onClick={() => saveAltText(editingAltTextId)}
                  disabled={savingAltText}
                  className="px-4 py-2.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {savingAltText ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Duke ruajtur...
                    </>
                  ) : (
                    'Ruaj'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full">
            <div className="p-6">
              <div className="flex items-center gap-4 mb-4">
                <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                  <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">Fshi Imazhin</h3>
                  <p className="text-slate-500">Ky veprim nuk mund të zhbëhet.</p>
                </div>
              </div>
              <p className="text-slate-600 mb-6">
                Jeni i sigurt që doni të fshini këtë imazh?
              </p>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmId(null)}
                  disabled={deleting}
                  className="px-4 py-2.5 text-slate-700 hover:bg-slate-100 rounded-lg transition-colors font-medium disabled:opacity-50"
                >
                  Anulo
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(deleteConfirmId)}
                  disabled={deleting}
                  className="px-4 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {deleting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Duke fshirë...
                    </>
                  ) : (
                    'Fshi'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PhotoManager;
