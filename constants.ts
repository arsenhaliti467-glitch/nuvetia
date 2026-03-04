
import { Product } from './types';

export const BRANDS = [
  'Exclusion',
  'Monge',
  'Gemon',
  'LeChat',
  'SpecialDog',
  'Simba',
  'Croci',
  'Record',
  'Amtra',
  'Best Friend',
  'Candioli',
  'Bobby',
  'Chuck'
];

export const MOCK_PRODUCTS: Product[] = [
  // Existing products...
  {
    id: '1',
    barcode: '8001234567',
    name: 'Exclusion Diet Renal Medium/Large',
    brand: 'Exclusion',
    price: 65.50,
    stock: 120,
    lowStockThreshold: 20,
    image: 'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '2',
    barcode: '8001234568',
    name: 'Monge Natural Superpremium All Breeds Puppy',
    brand: 'Monge',
    price: 58.00,
    stock: 45,
    lowStockThreshold: 15,
    image: 'https://images.unsplash.com/photo-1583337130417-3346a1be7dee?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '3',
    barcode: '8001234569',
    name: 'Gemon High Premium Quality Adult Chicken',
    brand: 'Gemon',
    price: 32.50,
    stock: 210,
    lowStockThreshold: 50,
    image: 'https://images.unsplash.com/photo-1568640347023-a616a30bc3bd?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '4',
    barcode: '8001234570',
    name: 'LeChat Excellence Sterilised Chicken',
    brand: 'LeChat',
    price: 12.90,
    stock: 0,
    lowStockThreshold: 10,
    image: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '5',
    barcode: '8001234571',
    name: 'Special Dog Excellence Mini Adult',
    brand: 'SpecialDog',
    price: 15.50,
    stock: 85,
    lowStockThreshold: 20,
    image: 'https://images.unsplash.com/photo-1541364983171-a8ba01d95cfc?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '6',
    barcode: '8001234572',
    name: 'Simba Monoprotein Pâté with Beef',
    brand: 'Simba',
    price: 1.85,
    stock: 1200,
    lowStockThreshold: 100,
    image: 'https://images.unsplash.com/photo-1591768793355-74d7af7385d7?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '7',
    barcode: '8001234573',
    name: 'Croci Dog Bed Orthopedic Luxury',
    brand: 'Croci',
    price: 89.00,
    stock: 12,
    lowStockThreshold: 5,
    image: 'https://images.unsplash.com/photo-1541781774459-bb2af2f05b55?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '8',
    barcode: '8001234574',
    name: 'Record Silicone Bowl Travel Red',
    brand: 'Record',
    price: 7.50,
    stock: 150,
    lowStockThreshold: 30,
    image: 'https://images.unsplash.com/photo-1535930891776-0c2dfb7fda1a?auto=format&fit=crop&q=80&w=200'
  },
  
  // Amtra - Pet products (aquariums, filters, fish food)
  {
    id: '9',
    barcode: '8010000001',
    name: 'Amtra Akvariumi Classic 54L',
    brand: 'Amtra',
    price: 125.00,
    stock: 15,
    lowStockThreshold: 5,
    image: 'https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '10',
    barcode: '8010000002',
    name: 'Amtra Filter Intern SF-2000',
    brand: 'Amtra',
    price: 35.00,
    stock: 45,
    lowStockThreshold: 10,
    image: 'https://images.unsplash.com/photo-1522069169874-c58ec4b76be5?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '11',
    barcode: '8010000003',
    name: 'Amtra Ushqim Për Peshq Tropikal 250ml',
    brand: 'Amtra',
    price: 8.50,
    stock: 200,
    lowStockThreshold: 50,
    image: 'https://images.unsplash.com/photo-1535591273668-578e31182c4f?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '12',
    barcode: '8010000004',
    name: 'Amtra Pompa Ajri AP-300',
    brand: 'Amtra',
    price: 18.00,
    stock: 60,
    lowStockThreshold: 15,
    image: 'https://images.unsplash.com/photo-1583337130417-3346a1be7dee?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '13',
    barcode: '8010000005',
    name: 'Amtra Ngrohës Akuariumi 200W',
    brand: 'Amtra',
    price: 22.00,
    stock: 80,
    lowStockThreshold: 20,
    image: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&q=80&w=200'
  },
  
  // Best Friend - Pet accessories (collars, leashes, beds)
  {
    id: '14',
    barcode: '8020000001',
    name: 'Best Friend Qafëzor Qenëve të Mëdhenj',
    brand: 'Best Friend',
    price: 15.00,
    stock: 120,
    lowStockThreshold: 25,
    image: 'https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '15',
    barcode: '8020000002',
    name: 'Best Friend Rrip Lëkure për Qen',
    brand: 'Best Friend',
    price: 12.00,
    stock: 150,
    lowStockThreshold: 30,
    image: 'https://images.unsplash.com/photo-1558929996-da64ba858215?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '16',
    barcode: '8020000003',
    name: 'Best Friend Shtratë Plushtë për Qen',
    brand: 'Best Friend',
    price: 45.00,
    stock: 25,
    lowStockThreshold: 8,
    image: 'https://images.unsplash.com/photo-1541781774459-bb2af2f05b55?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '17',
    barcode: '8020000004',
    name: 'Best Friend Karikë Cuku për Qen',
    brand: 'Best Friend',
    price: 3.50,
    stock: 500,
    lowStockThreshold: 100,
    image: 'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '18',
    barcode: '8020000005',
    name: 'Best Friend Rrip Shëtitje Retraktues',
    brand: 'Best Friend',
    price: 18.00,
    stock: 75,
    lowStockThreshold: 20,
    image: 'https://images.unsplash.com/photo-1558929996-da64ba858215?auto=format&fit=crop&q=80&w=200'
  },
  
  // Candioli - Pet supplements and healthcare
  {
    id: '19',
    barcode: '8030000001',
    name: 'Candioli Omega-3 Për Qen dhe Mace',
    brand: 'Candioli',
    price: 28.00,
    stock: 90,
    lowStockThreshold: 20,
    image: 'https://images.unsplash.com/photo-1583337130417-3346a1be7dee?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '20',
    barcode: '8030000002',
    name: 'Candioli Vitamine për Qenë Shtëpie',
    brand: 'Candioli',
    price: 22.00,
    stock: 110,
    lowStockThreshold: 25,
    image: 'https://images.unsplash.com/photo-1591768793355-74d7af7385d7?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '21',
    barcode: '8030000003',
    name: 'Candioli Glucosamine për Artikulacione',
    brand: 'Candioli',
    price: 35.00,
    stock: 65,
    lowStockThreshold: 15,
    image: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '22',
    barcode: '8030000004',
    name: 'Candioli Probiotikë për Sistemin Tretës',
    brand: 'Candioli',
    price: 19.50,
    stock: 85,
    lowStockThreshold: 20,
    image: 'https://images.unsplash.com/photo-1541364983171-a8ba01d95cfc?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '23',
    barcode: '8030000005',
    name: 'Candioli Veshë për Higjienë Veterinare',
    brand: 'Candioli',
    price: 12.00,
    stock: 140,
    lowStockThreshold: 30,
    image: 'https://images.unsplash.com/photo-1583511655857-d19b40a7a54e?auto=format&fit=crop&q=80&w=200'
  },
  
  // Bobby - Pet food and treats
  {
    id: '24',
    barcode: '8040000001',
    name: 'Bobby Adult Chicken & Rice 15kg',
    brand: 'Bobby',
    price: 38.00,
    stock: 200,
    lowStockThreshold: 40,
    image: 'https://images.unsplash.com/photo-1568640347023-a616a30bc3bd?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '25',
    barcode: '8040000002',
    name: 'Bobby Puppy Growth Formula 10kg',
    brand: 'Bobby',
    price: 32.00,
    stock: 120,
    lowStockThreshold: 25,
    image: 'https://images.unsplash.com/photo-1583337130417-3346a1be7dee?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '26',
    barcode: '8040000003',
    name: 'Bobby Snacks Rewards Trajtat',
    brand: 'Bobby',
    price: 5.50,
    stock: 400,
    lowStockThreshold: 80,
    image: 'https://images.unsplash.com/photo-1591768793355-74d7af7385d7?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '27',
    barcode: '8040000004',
    name: 'Bobby Dental Sticks për Higjienë Dhëmbësh',
    brand: 'Bobby',
    price: 7.00,
    stock: 300,
    lowStockThreshold: 60,
    image: 'https://images.unsplash.com/photo-1541781774459-bb2af2f05b55?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '28',
    barcode: '8040000005',
    name: 'Bobby Wet Food Për Qen Adult',
    brand: 'Bobby',
    price: 2.80,
    stock: 800,
    lowStockThreshold: 150,
    image: 'https://images.unsplash.com/photo-1591768793355-74d7af7385d7?auto=format&fit=crop&q=80&w=200'
  },
  
  // Chuck - Pet toys and accessories
  {
    id: '29',
    barcode: '8050000001',
    name: 'Chuck Top Gome për Qen',
    brand: 'Chuck',
    price: 6.00,
    stock: 250,
    lowStockThreshold: 50,
    image: 'https://images.unsplash.com/photo-1587300003388-59208cc962cb?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '30',
    barcode: '8050000002',
    name: 'Chuck Frisbee Silikon për Shëtitje',
    brand: 'Chuck',
    price: 9.00,
    stock: 180,
    lowStockThreshold: 40,
    image: 'https://images.unsplash.com/photo-1558929996-da64ba858215?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '31',
    barcode: '8050000003',
    name: 'Chuck Kërcënim Plushtë me Zë',
    brand: 'Chuck',
    price: 8.50,
    stock: 150,
    lowStockThreshold: 30,
    image: 'https://images.unsplash.com/photo-1541781774459-bb2af2f05b55?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '32',
    barcode: '8050000004',
    name: 'Chuck Rope Lojë Tërheqëse',
    brand: 'Chuck',
    price: 7.00,
    stock: 200,
    lowStockThreshold: 40,
    image: 'https://images.unsplash.com/photo-1583337130417-3346a1be7dee?auto=format&fit=crop&q=80&w=200'
  },
  {
    id: '33',
    barcode: '8050000005',
    name: 'Chuck Tunnel Lojë për Mace',
    brand: 'Chuck',
    price: 25.00,
    stock: 60,
    lowStockThreshold: 15,
    image: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&q=80&w=200'
  }
];

export const WAREHOUSE_LOCATIONS = ['Mag. Qendrore', 'Nishtulla', 'Plazh', 'Pika 3'];
