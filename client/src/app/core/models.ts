export type UserRole = 'customer' | 'restaurant_owner' | 'home_chef' | 'delivery_partner' | 'admin';
export type OrderStatus = 'pending' | 'preparing' | 'picked_up' | 'on_the_way' | 'delivered' | 'cancelled';

export interface User {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  address?: string;
  rewardPoints?: number;
  healthGoals?: string[];
}
export type Session = User & { token: string };

export interface Kitchen {
  _id: string;
  name: string;
  description?: string;
  location: string;
  cuisine: string[];
  rating: number;
  ratingCount?: number;
  image?: string;
  deliveryMinutes?: number;
  isOpen?: boolean;
  isApproved: boolean;
  providerType: 'restaurant' | 'home_chef';
  owner?: { name: string; email?: string };
  matchedDishes?: string[];
  createdAt?: string;
}

export interface Nutrition { calories: number; protein: number; carbs: number; fats: number }

export interface Dish {
  _id: string;
  restaurant: any;
  dishName: string;
  price: number;
  description?: string;
  image?: string;
  category?: string;
  isVeg?: boolean;
  isAvailable: boolean;
  nutritionInfo?: Nutrition;
}

export interface OrderItem { menuItem?: string; dishName: string; price: number; quantity: number }

export interface Order {
  _id: string;
  user: any;
  restaurant: any;
  items: OrderItem[];
  subtotal?: number;
  deliveryFee?: number;
  mealCredit?: number;
  pointsUsed?: number;
  totalPrice: number;
  status: OrderStatus;
  statusHistory?: { status: OrderStatus; at: string }[];
  deliveryAddress: string;
  deliveryPartner?: { _id: string; name: string; phone?: string } | null;
  review?: { rating?: number; comment?: string };
  createdAt: string;
  isMine?: boolean;
}

export interface Quote {
  subtotal: number;
  deliveryFee: number;
  mealCredit: number;
  pointsUsed: number;
  totalPrice: number;
  pointsToEarn: number;
  freeDeliveryFrom: number;
  mealsLeft: number;
  pointsBalance: number;
}

export interface Plan { id: string; planName: string; type: string; price: number; meals: number; features: string[] }
export interface Subscription { _id: string; status: 'pending' | 'active'; planName: string; endDate: string; remainingMeals: number; mealsPerWeek: number }

export interface GroupOrder {
  code: string;
  status: 'active' | 'completed' | 'cancelled';
  host: { _id: string; name: string };
  restaurant: { _id: string; name: string };
  members: { user: { _id: string; name: string }; items: OrderItem[] }[];
  order?: string;
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: 'Waiting for the kitchen',
  preparing: 'Being cooked',
  picked_up: 'Picked up',
  on_the_way: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled'
};
