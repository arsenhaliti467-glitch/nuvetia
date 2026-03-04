
import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import * as XLSX from 'xlsx';
import { 
  fetchProducts, 
  addProduct, 
  updateProduct, 
  deleteProduct,
  bulkDeleteProducts,
  subscribeToProducts,
  validateQuantity,
  uploadProductImage,
  getAllWarehouses,
  getAllStores,
  getInventoryByProduct,
  addProductQuantity,
  removeProductQuantity,
  adjustProductQuantity,
  fetchBrands,
  ensureDefaultBrand,
  getRecentInventoryActivity,
  getProductDeletionHistory,
  type LocalProduct,
  type InventoryActivityEntry,
  type ProductDeletionHistoryEntry,
  bulkImportProducts,
  parseCSVToImportProducts,
  generateImportTemplate,
  type BulkImportProduct,
  type ImportSummary
} from '../lib/products';
import type { Warehouse, Store, Inventory, LocationType } from '../types/supabase';
import { PhotoManager } from '../components/PhotoManager';
import { supabase } from '../lib/supabase';
import { EXCHANGE_RATE_ALL_TO_EUR, FIXED_EUR_TO_ALL_RATE, convertALLtoEUR, convertEURtoALL, getExchangeRateALLtoEUR } from '../lib/exchange-rate';
import { formatPriceEUR } from '../lib/pricing';

// Modal types
type ModalType = 'add' | 'remove' | 'adjust' | null;

// Notification type
interface Notification {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

// Extended product with inventory data
interface ProductWithInventory extends LocalProduct {
  inventory: { [locationId: string]: number };
}

const PREFERRED_BRAND_ORDER = [
  'Exclusion',
  'Monge',
  'Gemon',
  'LeChat',
  'SpecialDog',
  'Simba',
  'Amtra',
  'Croci',
  'Bobby',
  'Record',
  'Chuck',
  'Best Friend',
  'Candioli',
];

const normalizeBrandName = (name: string): string =>
  name.toLowerCase().replace(/\s+/g, ' ').trim();

const sortBrandsByPreferredOrder = (
  brandList: { id: string; name: string }[]
): { id: string; name: string }[] => {
  const rankMap = new Map(
    PREFERRED_BRAND_ORDER.map((name, index) => [normalizeBrandName(name), index])
  );

  return [...brandList].sort((a, b) => {
    const aRank = rankMap.get(normalizeBrandName(a.name)) ?? Number.MAX_SAFE_INTEGER;
    const bRank = rankMap.get(normalizeBrandName(b.name)) ?? Number.MAX_SAFE_INTEGER;

    if (aRank !== bRank) return aRank - bRank;
    return a.name.localeCompare(b.name);
  });
};

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function toStoredALL(lekAmount: number): number {
  // Store directly as ALL - no conversion needed
  if (!Number.isFinite(lekAmount) || lekAmount <= 0) return 0;
  return lekAmount;
}

const AdminInventory: React.FC = () => {
  // Products state
  const [products, setProducts] = useState<LocalProduct[]>([]);
  const [productInventory, setProductInventory] = useState<{ [productId: string]: Inventory[] }>({});
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [brands, setBrands] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [storeKey, setStoreKey] = useState(0); // Force re-render for stores
  const [warehouseKey, setWarehouseKey] = useState(0); // Force re-render for warehouses
  const refreshKey = storeKey + warehouseKey;
  const [inventoryKey, setInventoryKey] = useState(0); // Force re-render for inventory updates
  
  // Selected location
  const [selectedWarehouse, setSelectedWarehouse] = useState<Warehouse | null>(null);
  const [selectedStore, setSelectedStore] = useState<Store | null>(null);
  
  // Search and filters
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [sortColumn, setSortColumn] = useState<string>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  
  // Modal state
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [selectedProduct, setSelectedProduct] = useState<LocalProduct | null>(null);
  const [selectedLocationType, setSelectedLocationType] = useState<LocationType>('warehouse');
  const [selectedLocationId, setSelectedLocationId] = useState<string>('');
  
  // Form state
  const [quantityValue, setQuantityValue] = useState<number>(0);
  const [notes, setNotes] = useState('');
  
  // Notifications
  const [notifications, setNotifications] = useState<Notification[]>([]);
  
  // Refs
  const fileInputRef = useRef<HTMLInputElement>(null);
  const productImageRef = useRef<HTMLInputElement>(null);
  
  // Add product form state
  const [newProduct, setNewProduct] = useState({
    name: '',
    barcode: '',
    price: '',
    brand: ''
  });
  
  // Edit product state
  const [editingProduct, setEditingProduct] = useState<LocalProduct | null>(null);
  
  // Delete modal state
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteContext, setDeleteContext] = useState<{ type: 'single' | 'bulk', id?: string } | null>(null);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  
  // Add product modal state
  const [showAddModal, setShowAddModal] = useState(false);
  
  // Image upload state for Add Product
  const [newProductImageFile, setNewProductImageFile] = useState<File | null>(null);
  const [newProductImagePreview, setNewProductImagePreview] = useState<string | null>(null);
  const [uploadingNewImage, setUploadingNewImage] = useState(false);
  
  // Operation loading state
  const [isOperating, setIsOperating] = useState(false);
  
  // Import loading state
  const [isImporting, setIsImporting] = useState(false);
  
  // Import progress state
  const [importProgress, setImportProgress] = useState<{
    processed: number;
    total: number;
    currentChunk: number;
    totalChunks: number;
  } | null>(null);
  
  // Import summary state
  const [importSummary, setImportSummary] = useState<ImportSummary | null>(null);
  
  // Show import summary modal
  const [showImportSummary, setShowImportSummary] = useState(false);

  // History modal state
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyTab, setHistoryTab] = useState<'inventory' | 'deleted'>('inventory');
  const [inventoryHistory, setInventoryHistory] = useState<InventoryActivityEntry[]>([]);
  const [deletedProductsHistory, setDeletedProductsHistory] = useState<ProductDeletionHistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Add notification
  const addNotification = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    const id = Date.now().toString();
    setNotifications(prev => [...prev, { id, type, message }]);
    setTimeout(() => {
      setNotifications(prev => prev.filter(n => n.id !== id));
    }, 5000);
  }, []);

  // Handle new product image selection
  const handleNewProductImageChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!validTypes.includes(file.type)) {
      addNotification('error', 'Formati i imazhit nuk është i mbështetur. Ju lutem ngarkoni JPG, PNG ose WebP.');
      return;
    }
    
    if (file.size > 5 * 1024 * 1024) {
      addNotification('error', 'Imazhi është shumë i madh. Maksimumi është 5MB.');
      return;
    }
    
    setNewProductImageFile(file);
    const reader = new FileReader();
    reader.onload = (event) => {
      setNewProductImagePreview(event.target?.result as string);
    };
    reader.readAsDataURL(file);
  }, [addNotification]);

  // Clear new product image
  const clearNewProductImage = useCallback(() => {
    setNewProductImageFile(null);
    setNewProductImagePreview(null);
    if (productImageRef.current) productImageRef.current.value = '';
  }, []);

  // Ref to track selectedWarehouse for loadData
  const selectedWarehouseRef = useRef<Warehouse | null>(null);
  selectedWarehouseRef.current = selectedWarehouse;

  // Load all data
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Fetch warehouses, stores, and brands
      const [warehousesData, storesData, brandsData] = await Promise.all([
        getAllWarehouses(),
        getAllStores(),
        fetchBrands()
      ]);
      
      setWarehouses(warehousesData);
      setWarehouseKey(k => k + 1); // Force re-render after warehouses are set
      const sortedBrands = sortBrandsByPreferredOrder(brandsData);
      setBrands(sortedBrands);
      
      // Force display order: 1) Store Nishtulla, 2) Store Plazh, 3) Pika Store 3 (and variants)
      const getPreferredStoreRank = (name: string): number => {
        const normalized = name.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (normalized.includes('nishtulla')) return 0;
        if (normalized.includes('plazh')) return 1;
        if (normalized.includes('pika3') || normalized.includes('3storepika') || normalized.includes('pikastore3')) return 2;
        return 99;
      };

      const sortedStores = [...storesData].sort((a, b) => {
        const rankDiff = getPreferredStoreRank(a.name) - getPreferredStoreRank(b.name);
        if (rankDiff !== 0) return rankDiff;
        return a.name.localeCompare(b.name);
      });
      setStores(sortedStores);
      setStoreKey(k => k + 1); // Force re-render after stores are set
      
      // Set default warehouse (Mag.Qendrore)
      // Use ref to avoid stale closure issues
      const currentWarehouse = warehousesData.length > 0 && !selectedWarehouseRef.current 
        ? (warehousesData.find(w => w.name === 'Mag.Qendrore') || warehousesData[0])
        : selectedWarehouseRef.current;
      if (currentWarehouse) {
        setSelectedWarehouse(currentWarehouse);
      }
      
      // Set default brand for new product form
      // First ensure a General brand exists, then use it or the first available brand
      if (sortedBrands.length > 0) {
        setNewProduct(prev => ({ ...prev, brand: sortedBrands[0].name }));
      } else {
        // No brands available - try to create a General brand
        try {
          const defaultBrandId = await ensureDefaultBrand();
          // Fetch brands again to get the new brand
          const updatedBrands = sortBrandsByPreferredOrder(await fetchBrands());
          setBrands(updatedBrands);
          if (updatedBrands.length > 0) {
            setNewProduct(prev => ({ ...prev, brand: updatedBrands[0].name }));
          }
        } catch (err) {
          console.error('Error creating default brand:', err);
          // Still set empty brand - user can still add products without a brand
          setNewProduct(prev => ({ ...prev, brand: '' }));
        }
      }
      
      // Fetch products
      const productsData = await fetchProducts();
      setProducts(productsData);
      
      // Fetch inventory for all products in a single query (fix N+1)
      if (productsData.length > 0) {
        const productIds = productsData.map(p => p.id);
        const { data: inventoryRecords, error: invError } = await supabase
          .from('inventory')
          .select('*')
          .in('product_id', productIds);
        
        if (invError) {
          console.error('Error fetching inventory:', invError);
        }
        
        // Group inventory by product_id
        const inventoryData: { [productId: string]: Inventory[] } = {};
        (inventoryRecords || []).forEach(inv => {
          if (!inventoryData[inv.product_id]) {
            inventoryData[inv.product_id] = [];
          }
          inventoryData[inv.product_id].push(inv);
        });
        
        // Initialize empty array for products without inventory
        productsData.forEach(p => {
          if (!inventoryData[p.id]) {
            inventoryData[p.id] = [];
          }
        });
        
        setProductInventory(inventoryData);
      }
      
    } catch (err) {
      console.error('Error loading data:', err);
      setError('Failed to load inventory data. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []); // Empty deps - loadData should only run on mount

  // Ref to track if initial load is complete
  const initialLoadComplete = useRef(false);

  // Load inventory for a single product
  const loadProductInventory = useCallback(async (productId: string) => {
    try {
      const inv = await getInventoryByProduct(productId);
      setProductInventory(prev => ({
        ...prev,
        [productId]: inv
      }));
    } catch (err) {
      console.error('Error fetching inventory for product:', productId, err);
    }
  }, []);

  // Clear form when Add modal is closed
  useEffect(() => {
    if (!showAddModal) {
      setNewProduct({ name: '', barcode: '', price: '', brand: brands[0]?.name || '' });
      clearNewProductImage();
    }
  }, [showAddModal, clearNewProductImage]);

  // Get brands from dependency - extract to ref to avoid dependency loop
  const brandsRef = React.useRef(brands);
  brandsRef.current = brands;

  // Initial data load
  useEffect(() => {
    loadData();
    
    const subscription = subscribeToProducts((updatedProducts) => {
      setProducts(updatedProducts);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Get quantity for a product at a specific location
  const getQuantityAtLocation = useCallback((productId: string, locationType: LocationType, locationId: string): number => {
    const inv = productInventory[productId] || [];

    // Sum all rows for the same location to handle duplicate legacy rows safely.
    const quantity = inv
      .filter(i => {
      if (locationType === 'warehouse') {
        // For warehouse: match location_type and warehouse_id
        // Convert both to strings to handle UUID vs string type mismatch
        return i.location_type === 'warehouse' && String(i.warehouse_id) === String(locationId);
      } else {
        // For store: match location_type and store_id
        // The inventory records have a store_id field for store locations
        // Convert both to strings to handle UUID vs string type mismatch
        return i.location_type === 'store' && String(i.store_id) === String(locationId);
      }
    })
      .reduce((sum, row) => sum + (row.quantity_available || 0), 0);

    return quantity;
  }, [productInventory]);

  // Get total quantity across all locations
  // Deduplicate by location to avoid counting duplicate records
  const getTotalQuantity = useCallback((productId: string): number => {
    const inv = productInventory[productId] || [];
    
    // Create a map of unique locations (warehouse_id or store_id) to avoid duplicates
    const locationMap = new Map<string, number>();
    
    inv.forEach(i => {
      // Create a unique key for each location
      const locationKey = i.location_type === 'warehouse' 
        ? `warehouse_${i.warehouse_id}` 
        : `store_${i.store_id}`;
      
      // Sum all quantities for duplicate locations instead of ignoring duplicates
      const existingQty = locationMap.get(locationKey) || 0;
      locationMap.set(locationKey, existingQty + i.quantity_available);
    });
    
    // Sum all unique location quantities
    const total = Array.from(locationMap.values()).reduce((sum, qty) => sum + qty, 0);
    
    return total;
  }, [productInventory]);

  // Get warehouse quantity
  const getWarehouseQuantity = useCallback((productId: string): number => {
    if (!selectedWarehouse) return 0;
    return getQuantityAtLocation(productId, 'warehouse', selectedWarehouse.id);
  }, [productInventory, selectedWarehouse, getQuantityAtLocation]);

  // Get store quantity
  const getStoreQuantity = useCallback((productId: string, storeId: string): number => {
    return getQuantityAtLocation(productId, 'store', storeId);
  }, [productInventory, getQuantityAtLocation]);

  // Filtered and sorted products
  const filteredProducts = useMemo(() => {
    let result = products.filter(p => {
      const matchesSearch = 
        p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.barcode?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        p.brand?.toLowerCase().includes(searchTerm.toLowerCase());
      
      const matchesCategory = categoryFilter === 'all' || p.brand === categoryFilter;
      
      const totalQty = getTotalQuantity(p.id);
      const matchesLowStock = !lowStockOnly || totalQty < (p.lowStockThreshold || 10);
      
      return matchesSearch && matchesCategory && matchesLowStock;
    });

    result.sort((a, b) => {
      let aVal: string | number = a[sortColumn as keyof LocalProduct] ?? '';
      let bVal: string | number = b[sortColumn as keyof LocalProduct] ?? '';
      
      if (sortColumn === 'stock') {
        aVal = getTotalQuantity(a.id);
        bVal = getTotalQuantity(b.id);
      }
      
      if (typeof aVal === 'string') {
        aVal = aVal.toLowerCase();
        bVal = (bVal as string).toLowerCase();
      }
      
      if (sortDirection === 'asc') {
        return aVal > bVal ? 1 : -1;
      } else {
        return aVal < bVal ? 1 : -1;
      }
    });

    return result;
  }, [products, searchTerm, categoryFilter, lowStockOnly, sortColumn, sortDirection, getTotalQuantity]);

  // Stats
  const stats = useMemo(() => {
    let lowStockCount = 0;
    let outOfStockCount = 0;

    products.forEach(p => {
      const totalStock = getTotalQuantity(p.id);
      if (totalStock === 0) outOfStockCount++;
      else if (totalStock < (p.lowStockThreshold || 10)) lowStockCount++;
    });

    return { lowStockCount, outOfStockCount, totalProductsCount: products.length };
  }, [products, getTotalQuantity]);

  // Handle export CSV
  const handleExportCSV = () => {
    const warehouseName = selectedWarehouse?.name || 'Mag.Qendrore';
    const headers = ['Barkodi', 'Emri', 'Marka', `Stoku (${warehouseName})`, ...stores.map(s => `Stoku (${s.name})`), 'Totali'];
    
    const rows = products.map(p => [
      p.barcode || '',
      p.name,
      p.brand,
      getWarehouseQuantity(p.id).toString(),
      ...stores.map(s => getStoreQuantity(p.id, s.id).toString()),
      getTotalQuantity(p.id).toString()
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${String(cell || '').replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Inventari_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  };

  // Download template
  const downloadTemplate = () => {
    const template = generateImportTemplate(true, warehouses, stores);
    const blob = new Blob([template], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Template_Importi_Nuvetia_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addNotification('success', 'Template u shkarkua me sukses');
  };

  /**
   * Parse Excel file to import products
   */
  const parseExcelFile = async (file: File): Promise<BulkImportProduct[]> => {
    const data = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target?.result as ArrayBuffer);
      reader.onerror = (e) => reject(e);
      reader.readAsArrayBuffer(file);
    });

    const workbook = XLSX.read(data, { type: 'array' });
    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
    const jsonData = XLSX.utils.sheet_to_json<BulkImportProduct>(firstSheet, { header: 1 });

    if (jsonData.length < 2) {
      throw new Error('Excel duhet te permbaje te pakten nje rresht titulli dhe nje rresht te dhenash');
    }

    // Get headers from first row
    const headers = (jsonData[0] as any[]).map((h: any) => String(h).toLowerCase().trim());
    
    // Map column names
    const barcodeIdx = headers.findIndex((h: string) => 
      h === 'barkodi' || h === 'barcode' || h === 'sku' || h === 'barcod'
    );
    const nameIdx = headers.findIndex((h: string) => 
      h === 'emri' || h === 'name' || h === 'product_name'
    );
    const brandIdx = headers.findIndex((h: string) => 
      h === 'marka' || h === 'brand'
    );
    const priceIdx = headers.findIndex((h: string) => 
      h === 'cmimi' || h === 'price' || h === 'base_price'
    );
    const descIdx = headers.findIndex((h: string) => 
      h === 'pershkrimi' || h === 'description'
    );

    // Check required columns
    if (barcodeIdx < 0) {
      throw new Error('Kolona "Barkodi" nuk u gjet ne Excel. Sigurohuni qe keni kolonen "Barkodi" ne file.');
    }
    if (nameIdx < 0) {
      throw new Error('Kolona "Emri" nuk u gjet ne Excel. Sigurohuni qe keni kolonen "Emri" ne file.');
    }
    if (priceIdx < 0) {
      throw new Error('Kolona "Cmimi" nuk u gjet ne Excel. Sigurohuni qe keni kolonen "Cmimi" ne file.');
    }

    const products: BulkImportProduct[] = [];

    // Parse data rows
    for (let i = 1; i < jsonData.length; i++) {
      const row = jsonData[i] as any[];
      if (!row || row.length === 0) continue;

      const product: BulkImportProduct = {};

      if (barcodeIdx >= 0 && row[barcodeIdx]) {
        product.barcode = String(row[barcodeIdx]).trim();
      }
      if (nameIdx >= 0 && row[nameIdx]) {
        product.name = String(row[nameIdx]).trim();
      }
      if (brandIdx >= 0 && row[brandIdx]) {
        product.brand = String(row[brandIdx]).trim();
      }
      if (priceIdx >= 0 && row[priceIdx]) {
        const priceStr = String(row[priceIdx]).replace(/[^0-9.]/g, '');
        product.price = parseFloat(priceStr) || 0;
      }
      if (descIdx >= 0 && row[descIdx]) {
        product.description = String(row[descIdx]).trim();
      }

      // Look for warehouse/store quantity columns
      // Columns like "Stoku_Mag.Qendrore" or "Stoku_Nishtulla"
      warehouses.forEach(w => {
        const colName = `stoku_${w.name.toLowerCase().replace(/\s+/g, '_')}`;
        const idx = headers.findIndex(h => h === colName);
        if (idx >= 0 && row[idx]) {
          const qty = parseInt(String(row[idx])) || 0;
          if (qty > 0) {
            product.warehouse_qty = product.warehouse_qty || {};
            product.warehouse_qty[w.name] = qty;
          }
        }
      });

      stores.forEach(s => {
        const colName = `stoku_${s.name.toLowerCase().replace(/\s+/g, '_')}`;
        const idx = headers.findIndex(h => h === colName);
        if (idx >= 0 && row[idx]) {
          const qty = parseInt(String(row[idx])) || 0;
          if (qty > 0) {
            product.store_qty = product.store_qty || {};
            product.store_qty[s.name] = qty;
          }
        }
      });

      if (product.barcode && product.name) {
        products.push(product);
      }
    }

    return products;
  };

  // Handle import file (CSV or Excel)
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    const validTypes = [
      'text/csv',
      'application/csv',
      'text/comma-separated-values',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ];
    
    const fileExt = file.name.split('.').pop()?.toLowerCase();
    const isValidType = validTypes.includes(file.type) || 
      (file.type === '' && (fileExt === 'csv' || fileExt === 'xlsx' || fileExt === 'xls'));
    
    if (!isValidType) {
      addNotification('error', 'Formati i file-it nuk eshte i mbështetur. Ju lutem ngarkoni CSV ose Excel file.');
      return;
    }

    setIsImporting(true);
    setImportProgress(null);
    setImportSummary(null);
    addNotification('info', 'Duke filluar importin...');

    try {
      let productsToImport: BulkImportProduct[];

      // Parse file based on extension
      if (fileExt === 'xlsx' || fileExt === 'xls') {
        productsToImport = await parseExcelFile(file);
      } else {
        // CSV file
        const text = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (event) => resolve(event.target?.result as string);
          reader.onerror = (error) => reject(error);
          reader.readAsText(file);
        });

        // Build column maps for warehouse/store quantities
        const warehouseColumns: { [code: string]: string } = {};
        const storeColumns: { [code: string]: string } = {};
        warehouses.forEach(w => {
          warehouseColumns[w.name] = `Stoku_${w.name}`;
        });
        stores.forEach(s => {
          storeColumns[s.name] = `Stoku_${s.name}`;
        });

        productsToImport = parseCSVToImportProducts(text, warehouseColumns, storeColumns);
      }

      if (productsToImport.length === 0) {
        addNotification('error', 'Nuk u gjet asnje produkt valid per import.');
        setIsImporting(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }

      addNotification('info', `Duke importuar ${productsToImport.length} produkte...`);

      // Perform bulk import with chunked processing
      const summary = await bulkImportProducts(
        productsToImport,
        warehouses,
        stores,
        (progress) => {
          setImportProgress(progress);
        },
        50 // chunk size
      );

      setImportSummary(summary);
      
      // Show summary
      if (summary.successCount > 0) {
        addNotification('success', `U importuan me sukses ${summary.successCount} produkte!`);
      }

      if (summary.skippedCount > 0) {
        addNotification('info', `${summary.skippedCount} produkte u aneuan (te dhena te pavlefshme).`);
      }

      if (summary.failedCount > 0) {
        addNotification('error', `${summary.failedCount} produkte deshtuan. Shikoni detajet per me shume info.`);
      }

      // Show summary modal
      setShowImportSummary(true);

      // Reload data
      await loadData();

    } catch (err: any) {
      console.error('Error importing file:', err);
      addNotification('error', `Gabim gjate importit: ${err.message}`);
    } finally {
      setIsImporting(false);
      setImportProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  /**
   * Close import summary modal and clear summary
   */
  const closeImportSummary = () => {
    setShowImportSummary(false);
    setImportSummary(null);
  };

  const loadHistoryData = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const [inventoryRows, deletedRows] = await Promise.all([
        getRecentInventoryActivity(200),
        getProductDeletionHistory(200),
      ]);
      setInventoryHistory(inventoryRows);
      setDeletedProductsHistory(deletedRows);
    } catch (err: any) {
      console.error('Error loading history data:', err);
      addNotification('error', err?.message || 'Gabim ne ngarkimin e historikut');
    } finally {
      setLoadingHistory(false);
    }
  }, [addNotification]);

  const openHistoryModal = async () => {
    setShowHistoryModal(true);
    await loadHistoryData();
  };

  const formatHistoryDate = (isoDate: string): string => {
    try {
      return new Date(isoDate).toLocaleString('sq-AL', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoDate;
    }
  };

  const formatSnapshotSummary = (entry: ProductDeletionHistoryEntry): string => {
    const rows = Array.isArray(entry.inventory_snapshot) ? entry.inventory_snapshot : [];
    if (rows.length === 0) return 'Pa inventar';
    const preview = rows
      .slice(0, 2)
      .map((r) => `${r.location_name}: ${r.quantity_available}`)
      .join(', ');
    return rows.length > 2 ? `${preview} (+${rows.length - 2} lokacione)` : preview;
  };

  // Handle add product
  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate form data
    if (!newProduct.name?.trim()) {
      addNotification('error', 'Ju lutem plotësoni emrin e produktit');
      return;
    }
    
    if (!newProduct.price || parseFloat(newProduct.price) <= 0) {
      addNotification('error', 'Ju lutem plotësoni çmimin e vlefshëm');
      return;
    }
    
    let imageUrl: string | undefined;
    
    if (newProductImageFile) {
      setUploadingNewImage(true);
      try {
        imageUrl = await uploadProductImage(newProductImageFile);
      } catch (err: any) {
        console.error('Error uploading image:', err);
        addNotification('error', `Gabim në ngarkimin e imazhit: ${err.message}`);
        setUploadingNewImage(false);
        return;
      } finally {
        setUploadingNewImage(false);
      }
    }
    
    const productData = {
      name: newProduct.name.trim(),
      barcode: newProduct.barcode?.trim() || '',
      brand: newProduct.brand?.trim() || '',
      price: parseFloat(newProduct.price) || 0,
      stock: 0,
      lowStockThreshold: 10,
      image: imageUrl
    };
    
    try {
      await addProduct(productData);
      setNewProduct({ name: '', barcode: '', price: '', brand: brands[0]?.name || '' });
      clearNewProductImage();
      addNotification('success', 'Produkti u shtua me sukses');
      setShowAddModal(false);
      loadData();
    } catch (err: any) {
      console.error('Error adding product:', err);
      // Show user-friendly error message
      const errorMessage = err?.message || 'Gabim në shtimin e produktit';
      addNotification('error', errorMessage);
    }
  };

  // Handle save edit
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    
    try {
      await updateProduct(editingProduct.id, {
        name: editingProduct.name,
        barcode: editingProduct.barcode,
        brand: editingProduct.brand,
        price: editingProduct.price,
        stock: editingProduct.stock,
        lowStockThreshold: editingProduct.lowStockThreshold,
        image: editingProduct.image
      });
      
      setEditingProduct(null);
      addNotification('success', 'Product updated successfully');
      loadData();
    } catch (err) {
      console.error('Error updating product:', err);
      addNotification('error', 'Failed to update product');
    }
  };

  // Confirm delete
  const confirmDelete = async () => {
    try {
      if (deleteContext?.type === 'single' && deleteContext.id) {
        await deleteProduct(deleteContext.id);
        setSelectedProductIds(prev => prev.filter(id => id !== deleteContext.id));
        addNotification('success', 'Produkti u fshi nga databaza me sukses');
      } else if (deleteContext?.type === 'bulk' && selectedProductIds.length > 0) {
        // Use bulk delete for efficiency
        const deletedCount = await bulkDeleteProducts(selectedProductIds);
        setSelectedProductIds([]);
        addNotification('success', `${deletedCount} produkte u fshinë nga databaza me sukses`);
      }
      setIsDeleteModalOpen(false);
      await loadData();
      if (showHistoryModal) {
        await loadHistoryData();
      }
    } catch (err) {
      console.error('Error deleting product:', err);
      addNotification('error', err instanceof Error ? err.message : 'Gabim ne fshirjen e produkteve');
    }
  };

  // Handle quantity operation (add/remove/adjust)
  const handleQuantityOperation = async () => {
    if (!selectedProduct || quantityValue < 0) {
      addNotification('error', 'Please enter a valid quantity');
      return;
    }

    // For add/remove operations, require quantity > 0
    if (activeModal !== 'adjust' && quantityValue === 0) {
      addNotification('error', 'Please enter a quantity greater than 0');
      return;
    }

    if (!selectedLocationId) {
      addNotification('error', 'Please select a location');
      return;
    }

    setIsOperating(true);
    try {
      // For adjust operation, allow 0 (to set as out of stock)
      // For add/remove, require positive integer
      let isValid: boolean;
      if (activeModal === 'adjust') {
        isValid = Number.isInteger(quantityValue) && quantityValue >= 0;
      } else {
        isValid = validateQuantity(quantityValue);
      }
      
      if (!isValid) {
        addNotification('error', activeModal === 'adjust' ? 'Sasia duhet të jetë numër i plotë' : 'Sasia duhet të jetë numër i plotë pozitiv');
        setIsOperating(false);
        return;
      }

      const currentQty = getQuantityAtLocation(selectedProduct.id, selectedLocationType, selectedLocationId);

      if (activeModal === 'remove') {
        if (quantityValue > currentQty) {
          addNotification('error', 'Cannot remove more than available quantity');
          setIsOperating(false);
          return;
        }
        await removeProductQuantity(
          selectedProduct.id,
          selectedLocationType,
          selectedLocationId,
          quantityValue,
          notes || 'Manual quantity adjustment'
        );
      } else if (activeModal === 'adjust') {
        await adjustProductQuantity(
          selectedProduct.id,
          selectedLocationType,
          selectedLocationId,
          quantityValue,
          notes || 'Manual quantity adjustment'
        );
      } else {
        // Add operation
        await addProductQuantity(
          selectedProduct.id,
          selectedLocationType,
          selectedLocationId,
          quantityValue,
          notes || 'Manual quantity adjustment'
        );
      }

      addNotification('success', `Quantity ${activeModal === 'add' ? 'added' : activeModal === 'remove' ? 'removed' : 'adjusted'} successfully`);
      setActiveModal(null);
      setQuantityValue(0);
      setNotes('');
      loadProductInventory(selectedProduct.id);
      loadData();
      setInventoryKey(k => k + 1); // Force re-render after inventory update
    } catch (err: any) {
      console.error('Error handling quantity operation:', err);
      addNotification('error', `Failed to ${activeModal} quantity: ${err.message}`);
    } finally {
      setIsOperating(false);
    }
  };

  // Quick increment quantity by 1 (direct update without modal)
  const quickIncrement = async (product: LocalProduct, locationType: LocationType, locationId: string) => {
    if (!locationId) {
      addNotification('error', 'Ju lutem zgjidhni një lokacion');
      return;
    }
    
    setIsOperating(true);
    try {
      await addProductQuantity(product.id, locationType, locationId, 1, 'Quick +1 adjustment');
      addNotification('success', 'Sasia u rrit me 1');
      // FIX: Await the async functions to ensure state is updated before re-render
      // Add a small delay to allow Supabase to propagate the changes
      await new Promise(resolve => setTimeout(resolve, 100));
      await loadProductInventory(product.id);
      await loadData();
      setInventoryKey(k => k + 1); // Force re-render after inventory update
    } catch (err: any) {
      console.error('Error incrementing quantity:', err);
      addNotification('error', `Gabim: ${err.message}`);
    } finally {
      setIsOperating(false);
    }
  };

  // Quick decrement quantity by 1 (direct update without modal)
  const quickDecrement = async (product: LocalProduct, locationType: LocationType, locationId: string) => {
    if (!locationId) {
      addNotification('error', 'Ju lutem zgjidhni një lokacion');
      return;
    }
    
    const currentQty = getQuantityAtLocation(product.id, locationType, locationId);
    if (currentQty <= 0) {
      addNotification('error', 'Sasia nuk mund të jetë negative');
      return;
    }
    
    setIsOperating(true);
    try {
      await removeProductQuantity(product.id, locationType, locationId, 1, 'Quick -1 adjustment');
      addNotification('success', 'Sasia u zvogëlua me 1');
      // FIX: Await the async functions to ensure state is updated before re-render
      // Add a small delay to allow Supabase to propagate the changes
      await new Promise(resolve => setTimeout(resolve, 100));
      await loadProductInventory(product.id);
      await loadData();
      setInventoryKey(k => k + 1); // Force re-render after inventory update
    } catch (err: any) {
      console.error('Error decrementing quantity:', err);
      addNotification('error', `Gabim: ${err.message}`);
    } finally {
      setIsOperating(false);
    }
  };

  // Open quantity modal
  const openQuantityModal = (product: LocalProduct, operation: ModalType) => {
    setSelectedProduct(product);
    setActiveModal(operation);
    setQuantityValue(0);
    setNotes('');
    
    // Default to warehouse if selected, otherwise store
    if (selectedWarehouse) {
      setSelectedLocationType('warehouse');
      setSelectedLocationId(selectedWarehouse.id);
    } else if (stores.length > 0) {
      setSelectedLocationType('store');
      setSelectedLocationId(stores[0].id);
    }
  };

  // Loading state
  if (loading && products.length === 0) {
    return (
      <main className="flex-1 bg-slate-50 p-4 md:p-6 lg:p-8">
        <div className="max-w-[1800px] mx-auto flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <p className="text-slate-500 font-medium">Duke ngarkuar inventarin...</p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 bg-slate-50 p-4 md:p-6 lg:p-8">
      <div className="max-w-[1800px] mx-auto space-y-5">
        
        {/* Notifications */}
        <div className="fixed top-4 right-4 z-50 space-y-2">
          {notifications.map(n => (
            <div 
              key={n.id}
              className={`px-4 py-3 rounded-lg shadow-lg flex items-center gap-2 animate-in slide-in-from-right ${
                n.type === 'success' ? 'bg-emerald-500 text-white' :
                n.type === 'error' ? 'bg-red-500 text-white' : 'bg-blue-500 text-white'
              }`}
            >
              {n.type === 'success' && (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              )}
              {n.type === 'error' && (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              )}
              {n.type === 'info' && (
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              )}
              <span className="font-medium">{n.message}</span>
            </div>
          ))}
        </div>

        {/* Header */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 md:p-6">
          <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-5">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold text-slate-900">Inventari</h1>
              <p className="text-slate-500 mt-1">Menaxhoni produktet dhe sasinë e inventarit</p>
            </div>
            <div className="flex flex-wrap gap-2.5">
            {/* Delete Selected Button - only visible when products are selected */}
            {selectedProductIds.length > 0 && (
              <button
                onClick={() => {
                  setDeleteContext({ type: 'bulk' });
                  setIsDeleteModalOpen(true);
                }}
                className="h-10 px-4 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors font-medium flex items-center gap-2 animate-in fade-in"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                Fshi të Përzgjedhur ({selectedProductIds.length})
              </button>
            )}
            <button
              onClick={downloadTemplate}
              className="h-10 px-4 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors font-medium flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Template
            </button>
            <label className={`h-10 px-4 rounded-lg transition-colors font-medium flex items-center gap-2 cursor-pointer ${isImporting ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
              {isImporting ? (
                <>
                  <div className="w-5 h-5 border-2 border-slate-400 border-t-slate-600 rounded-full animate-spin" />
                  Duke importuar...
                </>
              ) : (
                <>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                  Importo
                </>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleImportFile}
                className="hidden"
                disabled={isImporting}
              />
            </label>
            <button
              onClick={handleExportCSV}
              className="h-10 px-4 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors font-medium flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              Eksporto
            </button>
            <button
              onClick={openHistoryModal}
              className="h-10 px-4 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 transition-colors font-medium flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Historiku
            </button>
            <button
              onClick={() => setShowAddModal(true)}
              className="h-10 px-4 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Shto Produkt
            </button>
            </div>
          </div>
          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
              Produkte të filtruara: {filteredProducts.length}
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold">
              Lokacione aktive: {warehouses.length + stores.length}
            </span>
            {lowStockOnly && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-100 text-amber-700 text-xs font-semibold">
                Pamje: Stoku i ulët
              </span>
            )}
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
          <div className="bg-white rounded-2xl p-5 md:p-6 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500 font-medium">Total Produkteve</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{stats.totalProductsCount}</p>
              </div>
              <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                </svg>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-2xl p-5 md:p-6 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500 font-medium">Stoku i Ulët</p>
                <p className="text-2xl font-bold text-amber-600 mt-1">{stats.lowStockCount}</p>
              </div>
              <div className="w-12 h-12 bg-amber-100 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
            </div>
          </div>
          
          <div className="bg-white rounded-2xl p-5 md:p-6 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-slate-500 font-medium">Pa Stok</p>
                <p className="text-2xl font-bold text-red-600 mt-1">{stats.outOfStockCount}</p>
              </div>
              <div className="w-12 h-12 bg-red-100 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                </svg>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-5 md:p-6 shadow-sm border border-slate-200">
            <div className="flex items-center justify-between">
              <div key={refreshKey}>
                <p className="text-sm text-slate-500 font-medium">Depo & Dyqane</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{warehouses.length + stores.length}</p>
              </div>
              <div className="w-12 h-12 bg-emerald-100 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl p-4 md:p-5 shadow-sm border border-slate-200">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
            <div className="xl:col-span-4 relative">
              <svg className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                placeholder="Kërko produkte..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-11 pl-10 pr-4 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
              />
            </div>

            <div className="xl:col-span-8 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {/* Store Selector */}
              <select
                value={selectedStore?.id || ''}
                onChange={(e) => {
                  const s = stores.find(s => s.id === e.target.value);
                  setSelectedStore(s || null);
                }}
                className="h-11 px-4 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all bg-white"
              >
                <option value="">Të Gjitha Dyqanet</option>
                {stores.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="h-11 px-4 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all bg-white"
              >
                <option value="all">Të Gjitha Markat</option>
                {brands.map(b => (
                  <option key={b.id} value={b.name}>{b.name}</option>
                ))}
              </select>

              <button
                onClick={() => setLowStockOnly(!lowStockOnly)}
                className={`h-11 px-4 border rounded-lg transition-all font-medium flex items-center justify-center gap-2 ${
                  lowStockOnly 
                    ? 'bg-amber-50 border-amber-200 text-amber-700' 
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                Stoku i Ulët
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setCategoryFilter('all');
                  setSelectedStore(null);
                  setLowStockOnly(false);
                }}
                className="h-11 px-4 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-50 transition-all font-medium"
              >
                Pastro
              </button>
            </div>
          </div>
        </div>

        {/* Products Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="px-4 md:px-5 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-700">
              Lista e produkteve <span className="text-slate-500">({filteredProducts.length})</span>
            </p>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-emerald-400" /> Ne stok</span>
              <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-amber-400" /> Stok i ulet</span>
              <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-red-400" /> Pa stok</span>
            </div>
          </div>
          <div className="overflow-auto max-h-[70vh]">
            <table className="w-full min-w-[1280px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="sticky top-0 z-20 text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50">
                    <input
                      type="checkbox"
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedProductIds(filteredProducts.map(p => p.id));
                        } else {
                          setSelectedProductIds([]);
                        }
                      }}
                      checked={selectedProductIds.length === filteredProducts.length && filteredProducts.length > 0}
                      className="rounded border-slate-300 text-primary focus:ring-primary/20"
                    />
                  </th>
                  <th 
                    className="sticky top-0 z-20 text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider cursor-pointer hover:bg-slate-100 transition-colors bg-slate-50"
                    onClick={() => {
                      setSortColumn('name');
                      setSortDirection(sortColumn === 'name' && sortDirection === 'asc' ? 'desc' : 'asc');
                    }}
                  >
                    Produkti
                  </th>
                  <th className="sticky top-0 z-20 text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50">
                    Barkodi
                  </th>
                  <th className="sticky top-0 z-20 text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50">
                    Marka
                  </th>
                  {/* Mag.Qendrore column */}
                  {selectedWarehouse && (
                    <th className="sticky top-0 z-20 text-center px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider bg-emerald-50">
                      {selectedWarehouse.name}
                    </th>
                  )}
                  {/* Store columns */}
                  {(selectedStore ? [selectedStore] : stores).map(store => (
                    <th key={store.id} className="sticky top-0 z-20 text-center px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider bg-blue-50">
                      {store.name}
                    </th>
                  ))}
                  <th 
                    className="sticky top-0 z-20 text-center px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider cursor-pointer hover:bg-slate-100 transition-colors bg-slate-50"
                    onClick={() => {
                      setSortColumn('stock');
                      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
                    }}
                  >
                    Totali
                  </th>
                  <th className="sticky top-0 z-20 text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50">
                    Statusi
                  </th>
                  <th className="sticky top-0 z-20 text-right px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider bg-slate-50">
                    Veprimet
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={9 + warehouses.length + stores.length} className="px-4 py-12 text-center">
                      <div className="flex flex-col items-center justify-center">
                        <svg className="w-12 h-12 text-slate-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                        </svg>
                        <p className="text-slate-500 font-medium">Nuk u gjetën produkte</p>
                        <p className="text-sm text-slate-400 mt-1">Shtoni produkte të reja ose ndryshoni filtrat</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map(product => {
                    const totalQty = getTotalQuantity(product.id);
                    const magQty = selectedWarehouse ? getWarehouseQuantity(product.id) : 0;
                    
                    return (
                      <tr key={`${product.id}-${inventoryKey}`} className="hover:bg-slate-50 transition-colors odd:bg-white even:bg-slate-50/30">
                        <td className="px-4 py-4">
                          <input
                            type="checkbox"
                            checked={selectedProductIds.includes(product.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedProductIds([...selectedProductIds, product.id]);
                              } else {
                                setSelectedProductIds(selectedProductIds.filter(id => id !== product.id));
                              }
                            }}
                            className="rounded border-slate-300 text-primary focus:ring-primary/20"
                          />
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            {product.image ? (
                              <img src={product.image} alt={product.name} className="w-10 h-10 rounded-lg object-cover" />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center">
                                <svg className="w-5 h-5 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                </svg>
                              </div>
                            )}
                            <div>
                              <p className="font-medium text-slate-900">{product.name}</p>
                              <p className="text-sm text-slate-500">{product.brand}</p>
                              <p className="text-xs text-slate-400">Min: {product.lowStockThreshold || 10}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-sm text-slate-600 font-mono">
                          {product.barcode || '-'}
                        </td>
                        <td className="px-4 py-3.5 text-sm text-slate-600">
                          {product.brand}
                        </td>
                        {/* Mag.Qendrore quantity */}
                        {selectedWarehouse && (
                          <td className="px-4 py-3 text-center bg-emerald-50/50 align-top">
                            <div className="flex flex-col items-center gap-1">
                              <span className="inline-flex items-center justify-center min-w-[32px] h-7 px-2 rounded-md font-semibold text-emerald-700 bg-white border border-emerald-200">{magQty}</span>
                              <div className="flex gap-1">
                                {/* Quick decrement */}
                                <button
                                  onClick={() => selectedWarehouse?.id && quickDecrement(product, 'warehouse', selectedWarehouse.id)}
                                  disabled={isOperating || magQty <= 0 || !selectedWarehouse?.id}
                                  className="inline-flex size-6 items-center justify-center bg-orange-100 text-orange-700 rounded hover:bg-orange-200 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                                  title="-1"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                                  </svg>
                                </button>
                                {/* Quick increment */}
                                <button
                                  onClick={() => quickIncrement(product, 'warehouse', selectedWarehouse?.id || '')}
                                  disabled={isOperating || !selectedWarehouse}
                                  className="inline-flex size-6 items-center justify-center bg-orange-100 text-orange-700 rounded hover:bg-orange-200 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                                  title="+1"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                  </svg>
                                </button>
                                {/* Edit button - opens adjust modal */}
                                <button
                                  onClick={() => openQuantityModal(product, 'adjust')}
                                  className="inline-flex size-6 items-center justify-center bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors"
                                  title="Rregullo"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                  </svg>
                                </button>
                              </div>
                            </div>
                          </td>
                        )}
                        {/* Store quantities */}
                        {(selectedStore ? [selectedStore] : stores).map(store => {
                          const storeQty = getStoreQuantity(product.id, store.id);
                          return (
                            <td key={store.id} className="px-4 py-3 text-center bg-blue-50/50 align-top">
                              <div className="flex flex-col items-center gap-1">
                                <span className="inline-flex items-center justify-center min-w-[32px] h-7 px-2 rounded-md font-semibold text-blue-700 bg-white border border-blue-200">{storeQty}</span>
                                <div className="flex gap-1">
                                  {/* Quick decrement for store */}
                                  <button
                                    onClick={() => quickDecrement(product, 'store', store.id)}
                                    disabled={isOperating || storeQty <= 0}
                                    className="inline-flex size-6 items-center justify-center bg-orange-100 text-orange-700 rounded hover:bg-orange-200 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                                    title="-1"
                                  >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                                    </svg>
                                  </button>
                                  {/* Quick increment for store */}
                                  <button
                                    onClick={() => quickIncrement(product, 'store', store.id)}
                                    disabled={isOperating}
                                    className="inline-flex size-6 items-center justify-center bg-orange-100 text-orange-700 rounded hover:bg-orange-200 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                                    title="+1"
                                  >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                                    </svg>
                                  </button>
                                  {/* Edit button for store - opens adjust modal */}
                                  <button
                                    onClick={() => {
                                      setSelectedProduct(product);
                                      setActiveModal('adjust');
                                      setSelectedLocationType('store');
                                      setSelectedLocationId(store.id);
                                      setQuantityValue(storeQty);
                                      setNotes('');
                                    }}
                                    className="inline-flex size-6 items-center justify-center bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors"
                                    title="Rregullo"
                                  >
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                    </svg>
                                  </button>
                                </div>
                              </div>
                            </td>
                          );
                        })}
                        {/* Total */}
                        <td className="px-4 py-3.5 text-center">
                          <span className="inline-flex items-center justify-center min-w-[38px] h-8 px-2 rounded-md bg-slate-100 border border-slate-200 font-semibold text-slate-900">{totalQty}</span>
                        </td>
                        {/* Status */}
                        <td className="px-4 py-3.5">
                          {totalQty === 0 ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                              Pa Stok
                            </span>
                          ) : totalQty < (product.lowStockThreshold || 10) ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                              Stoku i Ulët
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">
                              Në Stok
                            </span>
                          )}
                        </td>
                        {/* Actions */}
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => setEditingProduct(product)}
                              className="p-2 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors border border-transparent hover:border-slate-200"
                              title="Edito"
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                              </svg>
                            </button>
                            <button
                              onClick={() => {
                                setDeleteContext({ type: 'single', id: product.id });
                                setIsDeleteModalOpen(true);
                              }}
                              className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100"
                              title="Fshi"
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Add Product Modal */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              <div className="p-6 border-b border-slate-100">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-semibold text-slate-900">Shto Produkt të Ri</h2>
                  <button
                    onClick={() => setShowAddModal(false)}
                    className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>
              
              <form onSubmit={handleAddProduct} className="p-6 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 mb-1">Emri i Produktit *</label>
                    <input
                      type="text"
                      value={newProduct.name}
                      onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                      required
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Barkodi</label>
                    <input
                      type="text"
                      value={newProduct.barcode}
                      onChange={(e) => setNewProduct({ ...newProduct, barcode: e.target.value })}
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Cmimi</label>
                    <input
                      type="number"
                      step="0.01"
                      value={newProduct.price}
                      onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })}
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                      required
                    />
                  </div>
                  
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 mb-1">Marka</label>
                    <select
                      value={newProduct.brand}
                      onChange={(e) => setNewProduct({ ...newProduct, brand: e.target.value })}
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all bg-white"
                    >
                      {brands.map(b => (
                        <option key={b.id} value={b.name}>{b.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 mb-1">Imazhi</label>
                    <div className="flex items-start gap-4">
                      <div className="flex-1">
                        <input
                          ref={productImageRef}
                          type="file"
                          accept="image/*"
                          onChange={handleNewProductImageChange}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => productImageRef.current?.click()}
                          className="w-full px-4 py-3 border-2 border-dashed border-slate-200 rounded-lg hover:border-primary hover:bg-primary/5 transition-colors flex items-center justify-center gap-2 text-slate-500"
                        >
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          Zgjidh Imazh
                        </button>
                        <p className="text-xs text-slate-400 mt-1">JPG, PNG ose WebP (max 5MB)</p>
                      </div>
                      {newProductImagePreview && (
                        <div className="relative">
                          <img src={newProductImagePreview} alt="Preview" className="w-20 h-20 rounded-lg object-cover" />
                          <button
                            type="button"
                            onClick={clearNewProductImage}
                            className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600 transition-colors"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-4 py-2.5 text-slate-700 hover:bg-slate-100 rounded-lg transition-colors font-medium"
                  >
                    Anulo
                  </button>
                  <button
                    type="submit"
                    disabled={uploadingNewImage}
                    className="px-6 py-2.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                  >
                    {uploadingNewImage ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Duke ngarkuar...
                      </>
                    ) : (
                      <>
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                        </svg>
                        Shto Produktin
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Quantity Operation Modal */}
        {activeModal && selectedProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-xl shadow-xl max-w-md w-full">
              <div className="p-6 border-b border-slate-100">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-semibold text-slate-900">
                    {activeModal === 'add' ? 'Shto Sasi' : activeModal === 'remove' ? 'Hiq Sasi' : 'Rregullo Sasi'}
                  </h2>
                  <button
                    onClick={() => setActiveModal(null)}
                    className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <div className="bg-slate-50 rounded-lg p-4">
                  <p className="font-medium text-slate-900">{selectedProduct.name}</p>
                  <p className="text-sm text-slate-500">{selectedProduct.brand}</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Lokacioni</label>
                  <select
                    value={`${selectedLocationType}-${selectedLocationId}`}
                    onChange={(e) => {
                      const [type, id] = e.target.value.split('-');
                      setSelectedLocationType(type as LocationType);
                      setSelectedLocationId(id);
                    }}
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all bg-white"
                  >
                    {selectedWarehouse && (
                      <option value={`warehouse-${selectedWarehouse.id}`}>{selectedWarehouse.name}</option>
                    )}
                    {stores.map(s => (
                      <option key={s.id} value={`store-${s.id}`}>{s.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {activeModal === 'add' ? 'Sasia për të shtuar' : activeModal === 'remove' ? 'Sasia për të hequr' : 'Sasia e re'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={quantityValue}
                    onChange={(e) => setQuantityValue(parseInt(e.target.value) || 0)}
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Shënime</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={3}
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    placeholder="Shtoni shënime nëse nevojitet..."
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="px-4 py-2.5 text-slate-700 hover:bg-slate-100 rounded-lg transition-colors font-medium"
                  >
                    Anulo
                  </button>
                  <button
                    onClick={handleQuantityOperation}
                    disabled={isOperating || (activeModal !== 'adjust' && !quantityValue)}
                    className={`px-6 py-2.5 rounded-lg transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 ${
                      activeModal === 'add' ? 'bg-emerald-600 text-white hover:bg-emerald-700' :
                      activeModal === 'remove' ? 'bg-red-600 text-white hover:bg-red-700' :
                      'bg-blue-600 text-white hover:bg-blue-700'
                    }`}
                  >
                    {isOperating ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Duke procesuar...
                      </>
                    ) : (
                      activeModal === 'add' ? 'Shto' : activeModal === 'remove' ? 'Hiq' : 'Rregullo'
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Edit Product Modal */}
        {editingProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
              <div className="p-6 border-b border-slate-100">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-semibold text-slate-900">Edito Produktin</h2>
                  <button
                    onClick={() => setEditingProduct(null)}
                    className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>
              
              <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-slate-700 mb-1">Emri i Produktit *</label>
                    <input
                      type="text"
                      value={editingProduct.name}
                      onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                      required
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Barkodi</label>
                    <input
                      type="text"
                      value={editingProduct.barcode || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, barcode: e.target.value })}
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Cmimi</label>
                    <input
                      type="number"
                      step="0.01"
                      value={editingProduct.price}
                      onChange={(e) => setEditingProduct({ ...editingProduct, price: parseFloat(e.target.value) || 0 })}
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Marka</label>
                    <select
                      value={editingProduct.brand}
                      onChange={(e) => setEditingProduct({ ...editingProduct, brand: e.target.value })}
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all bg-white"
                    >
                      {brands.map(b => (
                        <option key={b.id} value={b.name}>{b.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Stoku Minimal</label>
                    <input
                      type="number"
                      min="0"
                      value={editingProduct.lowStockThreshold || 10}
                      onChange={(e) => setEditingProduct({ ...editingProduct, lowStockThreshold: parseInt(e.target.value) || 0 })}
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
                    />
                  </div>

                </div>

                {/* Photos Section */}
                <div className="border-t border-slate-100 pt-4 mt-4">
                  <h3 className="text-sm font-semibold text-slate-700 mb-3 flex items-center gap-2">
                    <svg className="w-5 h-5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    Fotot e Produktit
                  </h3>
                  <PhotoManager 
                    productId={editingProduct.id}
                    onPrimaryImageChange={(imageUrl) => {
                      // Update the product's image field when primary image changes
                      setEditingProduct({ ...editingProduct, image: imageUrl });
                    }}
                  />
                </div>

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="px-4 py-2.5 text-slate-700 hover:bg-slate-100 rounded-lg transition-colors font-medium"
                  >
                    Anulo
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium flex items-center gap-2"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    Ruaj Ndryshimet
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Import Summary Modal */}
        {showImportSummary && importSummary && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
            <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto my-8">
              <div className="p-6">
                <div className="flex items-center gap-4 mb-6">
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                    importSummary.successCount > 0 ? 'bg-emerald-100' : 'bg-amber-100'
                  }`}>
                    {importSummary.successCount > 0 ? (
                      <svg className="w-6 h-6 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      <svg className="w-6 h-6 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                    )}
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">Rezultati i Importit</h3>
                    <p className="text-slate-500">Detajet e procesit te importit</p>
                  </div>
                </div>

                {/* Summary Stats */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                  <div className="bg-slate-50 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-slate-900">{importSummary.totalRows}</div>
                    <div className="text-sm text-slate-500">Gjithsej Rreshta</div>
                  </div>
                  <div className="bg-emerald-50 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-emerald-600">{importSummary.successCount}</div>
                    <div className="text-sm text-slate-500">Sukses</div>
                  </div>
                  <div className="bg-red-50 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-red-600">{importSummary.failedCount}</div>
                    <div className="text-sm text-slate-500">Dështuan</div>
                  </div>
                  <div className="bg-amber-50 rounded-lg p-4 text-center">
                    <div className="text-2xl font-bold text-amber-600">{importSummary.skippedCount}</div>
                    <div className="text-sm text-slate-500">U anuluan</div>
                  </div>
                </div>

                {/* Error Details */}
                {importSummary.errors.length > 0 && (
                  <div className="mb-6">
                    <h4 className="font-semibold text-slate-900 mb-3">Detajet e Gabimeve:</h4>
                    <div className="bg-red-50 rounded-lg p-4 max-h-60 overflow-y-auto">
                      <ul className="space-y-2">
                        {importSummary.errors.slice(0, 20).map((error, idx) => (
                          <li key={idx} className="text-sm text-red-700 flex gap-2">
                            <span className="font-medium shrink-0">Rreshti {error.rowNumber}:</span>
                            <span>{error.message}</span>
                          </li>
                        ))}
                        {importSummary.errors.length > 20 && (
                          <li className="text-sm text-slate-500 italic">
                            ... dhe {importSummary.errors.length - 20} gabime të tjera
                          </li>
                        )}
                      </ul>
                    </div>
                  </div>
                )}

                {/* Success Message */}
                {importSummary.successCount > 0 && importSummary.failedCount === 0 && (
                  <div className="bg-emerald-50 rounded-lg p-4 mb-6">
                    <p className="text-emerald-700">
                      Të gjitha produktet u importuan me sukses! Produktet e reja janë shtuar në inventar.
                    </p>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    onClick={closeImportSummary}
                    className="px-6 py-2.5 bg-primary text-white rounded-lg hover:bg-primary/90 transition-colors font-medium"
                  >
                    Mbyll
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* History Modal */}
        {showHistoryModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
            <div className="bg-white rounded-xl shadow-xl max-w-6xl w-full max-h-[90vh] overflow-y-auto my-8">
              <div className="p-6 border-b border-slate-100">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">Historiku i Inventarit</h3>
                    <p className="text-slate-500 text-sm">Levzijet e stokut dhe produktet e fshira</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={loadHistoryData}
                      className="px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                      Rifresko
                    </button>
                    <button
                      onClick={() => setShowHistoryModal(false)}
                      className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </div>
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={() => setHistoryTab('inventory')}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      historyTab === 'inventory'
                        ? 'bg-primary text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Levizjet e Inventarit
                  </button>
                  <button
                    onClick={() => setHistoryTab('deleted')}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                      historyTab === 'deleted'
                        ? 'bg-primary text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    Produktet e Fshira
                  </button>
                </div>
              </div>

              <div className="p-6">
                {loadingHistory ? (
                  <div className="py-12 flex items-center justify-center">
                    <div className="flex items-center gap-3 text-slate-500">
                      <div className="w-5 h-5 border-2 border-slate-300 border-t-slate-600 rounded-full animate-spin" />
                      Duke ngarkuar historikun...
                    </div>
                  </div>
                ) : historyTab === 'inventory' ? (
                  inventoryHistory.length === 0 ? (
                    <div className="py-12 text-center text-slate-500">Nuk ka levizje te inventarit per momentin.</div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[900px]">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-100">
                            <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Data</th>
                            <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Produkti</th>
                            <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Veprimi</th>
                            <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Lokacioni</th>
                            <th className="text-right px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Ndryshimi</th>
                            <th className="text-right px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Nga -&gt; Ne</th>
                            <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Shenime</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {inventoryHistory.map((row) => (
                            <tr key={row.id} className="hover:bg-slate-50">
                              <td className="px-4 py-3 text-sm text-slate-600">{formatHistoryDate(row.created_at)}</td>
                              <td className="px-4 py-3 text-sm text-slate-900">
                                <div className="font-medium">{row.product_name}</div>
                                <div className="text-xs text-slate-500">{row.product_sku || '-'}</div>
                              </td>
                              <td className="px-4 py-3 text-sm text-slate-700 uppercase">{row.transaction_type}</td>
                              <td className="px-4 py-3 text-sm text-slate-600">{row.location_type} / {row.location_id.slice(0, 8)}</td>
                              <td className={`px-4 py-3 text-sm text-right font-semibold ${row.quantity_change >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                {row.quantity_change >= 0 ? '+' : ''}{row.quantity_change}
                              </td>
                                <td className="px-4 py-3 text-sm text-right text-slate-700">{`${row.previous_quantity} -> ${row.new_quantity}`}</td>
                              <td className="px-4 py-3 text-sm text-slate-600">{row.notes || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : deletedProductsHistory.length === 0 ? (
                  <div className="py-12 text-center text-slate-500">Nuk ka produkte te fshira ende.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[980px]">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-100">
                          <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Data</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Produkti</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Barkodi</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Marka</th>
                          <th className="text-right px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Cmimi</th>
                          <th className="text-right px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Stoku Para Fshirjes</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Inventari</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Fshire Nga</th>
                          <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Konteksti</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {deletedProductsHistory.map((row) => {
                          const actorName = row.deleted_user
                            ? `${row.deleted_user.first_name || ''} ${row.deleted_user.last_name || ''}`.trim() || row.deleted_user.email
                            : row.deleted_by || '-';
                          return (
                            <tr key={row.id} className="hover:bg-slate-50">
                              <td className="px-4 py-3 text-sm text-slate-600">{formatHistoryDate(row.deleted_at)}</td>
                              <td className="px-4 py-3 text-sm font-medium text-slate-900">{row.product_name}</td>
                              <td className="px-4 py-3 text-sm text-slate-600">{row.barcode || '-'}</td>
                              <td className="px-4 py-3 text-sm text-slate-600">{row.brand || '-'}</td>
                              <td className="px-4 py-3 text-sm text-right text-slate-700">
                                {typeof row.price === 'number' ? formatPriceEUR(row.price) : '-'}
                              </td>
                              <td className="px-4 py-3 text-sm text-right font-semibold text-slate-900">{row.total_stock}</td>
                              <td className="px-4 py-3 text-sm text-slate-600">{formatSnapshotSummary(row)}</td>
                              <td className="px-4 py-3 text-sm text-slate-600">{actorName}</td>
                              <td className="px-4 py-3 text-sm text-slate-600 uppercase">{row.delete_context || '-'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {isDeleteModalOpen && (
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
                    <h3 className="text-lg font-semibold text-slate-900">Konfirmo Fshirjen</h3>
                    <p className="text-slate-500">Ky veprim nuk mund të zhbëhet.</p>
                  </div>
                </div>
                <p className="text-slate-600 mb-6">
                  {deleteContext?.type === 'bulk' 
                    ? `Jeni duke fshirë ${selectedProductIds.length} produkte. Jeni i sigurt?`
                    : 'Jeni duke fshirë këtë produkt. Jeni i sigurt?'}
                </p>
                <div className="flex justify-end gap-3">
                  <button
                    onClick={() => {
                      setIsDeleteModalOpen(false);
                      setDeleteContext(null);
                    }}
                    className="px-4 py-2.5 text-slate-700 hover:bg-slate-100 rounded-lg transition-colors font-medium"
                  >
                    Anulo
                  </button>
                  <button
                    onClick={confirmDelete}
                    className="px-4 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
                  >
                    Fshi
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
};

export default AdminInventory;



