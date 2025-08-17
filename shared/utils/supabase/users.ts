import { getSupabaseClient } from './client';

export interface User {
  id: string;
  auth_user_id?: string;
  full_name: string;
  email: string;
  phone?: string;
  date_of_birth?: string;
  gender?: 'male' | 'female' | 'other' | 'prefer_not_to_say';
  
  // Address Information
  primary_address?: string;
  primary_latitude?: number;
  primary_longitude?: number;
  secondary_address?: string;
  secondary_latitude?: number;
  secondary_longitude?: number;
  saved_addresses?: SavedAddress[];
  
  // Preferences
  preferred_language?: string;
  preferred_currency?: string;
  notification_preferences?: NotificationPreferences;
  
  // Profile
  profile_picture_url?: string;
  is_verified_phone?: boolean;
  is_verified_email?: boolean;
  
  // Account Status
  is_active?: boolean;
  is_premium?: boolean;
  loyalty_points?: number;
  
  // Order History Summary
  total_orders?: number;
  total_spent?: number;
  last_order_date?: string;
  
  // Timestamps
  created_at?: string;
  updated_at?: string;
  last_login?: string;
}

export interface SavedAddress {
  id: string;
  name: string; // e.g., "Home", "Office", "Mom's House"
  address: string;
  latitude?: number;
  longitude?: number;
  is_default?: boolean;
  instructions?: string; // Delivery instructions
}

export interface NotificationPreferences {
  email: boolean;
  sms: boolean;
  push: boolean;
  order_updates: boolean;
  promotional: boolean;
  new_offers: boolean;
}

/**
 * Get current user's profile
 */
export async function getCurrentUserProfile(): Promise<{
  success: boolean;
  user?: User;
  error?: string;
}> {
  try {
    const supabase = getSupabaseClient();
    
    // Get current auth user
    const { data: authData, error: authError } = await supabase.auth.getUser();
    
    if (authError || !authData.user) {
      return {
        success: false,
        error: 'User not authenticated'
      };
    }

    // Get user profile
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('*')
      .eq('auth_user_id', authData.user.id)
      .single();

    if (userError) {
      return {
        success: false,
        error: 'Failed to fetch user profile: ' + userError.message
      };
    }

    return {
      success: true,
      user: userData
    };
  } catch (error: any) {
    return {
      success: false,
      error: 'An error occurred: ' + error.message
    };
  }
}

/**
 * Create or update user profile
 */
export async function upsertUserProfile(userProfile: Partial<User>): Promise<{
  success: boolean;
  user?: User;
  error?: string;
}> {
  try {
    const supabase = getSupabaseClient();
    
    // Get current auth user
    const { data: authData, error: authError } = await supabase.auth.getUser();
    
    if (authError || !authData.user) {
      return {
        success: false,
        error: 'User not authenticated'
      };
    }

    // Prepare user data
    const userData = {
      ...userProfile,
      auth_user_id: authData.user.id,
      email: userProfile.email || authData.user.email,
    };

    // Upsert user profile
    const { data, error } = await supabase
      .from('users')
      .upsert(userData, { 
        onConflict: 'auth_user_id',
        ignoreDuplicates: false 
      })
      .select()
      .single();

    if (error) {
      return {
        success: false,
        error: 'Failed to save user profile: ' + error.message
      };
    }

    return {
      success: true,
      user: data
    };
  } catch (error: any) {
    return {
      success: false,
      error: 'An error occurred: ' + error.message
    };
  }
}

/**
 * Update user's primary address
 */
export async function updateUserAddress(
  address: string,
  latitude?: number,
  longitude?: number
): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = getSupabaseClient();
    
    const { data: authData, error: authError } = await supabase.auth.getUser();
    
    if (authError || !authData.user) {
      return {
        success: false,
        error: 'User not authenticated'
      };
    }

    const { error } = await supabase
      .from('users')
      .update({
        primary_address: address,
        primary_latitude: latitude,
        primary_longitude: longitude,
        updated_at: new Date().toISOString()
      })
      .eq('auth_user_id', authData.user.id);

    if (error) {
      return {
        success: false,
        error: 'Failed to update address: ' + error.message
      };
    }

    return { success: true };
  } catch (error: any) {
    return {
      success: false,
      error: 'An error occurred: ' + error.message
    };
  }
}

/**
 * Add a saved address for the user
 */
export async function addSavedAddress(
  savedAddress: Omit<SavedAddress, 'id'>
): Promise<{ success: boolean; error?: string }> {
  try {
    const currentProfile = await getCurrentUserProfile();
    
    if (!currentProfile.success || !currentProfile.user) {
      return {
        success: false,
        error: 'Failed to get user profile'
      };
    }

    const existingAddresses = currentProfile.user.saved_addresses || [];
    const newAddress: SavedAddress = {
      ...savedAddress,
      id: `addr_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
    };

    // If this is set as default, make others non-default
    if (newAddress.is_default) {
      existingAddresses.forEach(addr => addr.is_default = false);
    }

    const updatedAddresses = [...existingAddresses, newAddress];

    const updateResult = await upsertUserProfile({
      id: currentProfile.user.id,
      saved_addresses: updatedAddresses
    });

    return {
      success: updateResult.success,
      error: updateResult.error
    };
  } catch (error: any) {
    return {
      success: false,
      error: 'An error occurred: ' + error.message
    };
  }
}

/**
 * Update user's notification preferences
 */
export async function updateNotificationPreferences(
  preferences: Partial<NotificationPreferences>
): Promise<{ success: boolean; error?: string }> {
  try {
    const currentProfile = await getCurrentUserProfile();
    
    if (!currentProfile.success || !currentProfile.user) {
      return {
        success: false,
        error: 'Failed to get user profile'
      };
    }

    const currentPreferences = currentProfile.user.notification_preferences || {
      email: true,
      sms: true,
      push: true,
      order_updates: true,
      promotional: false,
      new_offers: true
    };

    const updatedPreferences: NotificationPreferences = {
      ...currentPreferences,
      ...preferences
    };

    const updateResult = await upsertUserProfile({
      id: currentProfile.user.id,
      notification_preferences: updatedPreferences
    });

    return {
      success: updateResult.success,
      error: updateResult.error
    };
  } catch (error: any) {
    return {
      success: false,
      error: 'An error occurred: ' + error.message
    };
  }
}

/**
 * Get all users (admin only)
 */
export async function getAllUsers(
  limit: number = 50,
  offset: number = 0
): Promise<{
  success: boolean;
  users?: User[];
  total?: number;
  error?: string;
}> {
  try {
    const supabase = getSupabaseClient();

    // Get users with pagination
    const { data, error, count } = await supabase
      .from('user_profiles')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      return {
        success: false,
        error: 'Failed to fetch users: ' + error.message
      };
    }

    return {
      success: true,
      users: data || [],
      total: count || 0
    };
  } catch (error: any) {
    return {
      success: false,
      error: 'An error occurred: ' + error.message
    };
  }
}

/**
 * Search users by name or email (admin only)
 */
export async function searchUsers(
  query: string,
  limit: number = 20
): Promise<{
  success: boolean;
  users?: User[];
  error?: string;
}> {
  try {
    const supabase = getSupabaseClient();

    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .or(`full_name.ilike.%${query}%,email.ilike.%${query}%`)
      .limit(limit)
      .order('created_at', { ascending: false });

    if (error) {
      return {
        success: false,
        error: 'Failed to search users: ' + error.message
      };
    }

    return {
      success: true,
      users: data || []
    };
  } catch (error: any) {
    return {
      success: false,
      error: 'An error occurred: ' + error.message
    };
  }
}

/**
 * Update user's loyalty points (admin/system function)
 */
export async function updateLoyaltyPoints(
  userId: string,
  pointsToAdd: number,
  reason?: string
): Promise<{ success: boolean; newTotal?: number; error?: string }> {
  try {
    const supabase = getSupabaseClient();

    // Get current points
    const { data: currentUser, error: fetchError } = await supabase
      .from('users')
      .select('loyalty_points')
      .eq('id', userId)
      .single();

    if (fetchError) {
      return {
        success: false,
        error: 'Failed to fetch current points: ' + fetchError.message
      };
    }

    const newTotal = (currentUser.loyalty_points || 0) + pointsToAdd;

    // Update points
    const { error: updateError } = await supabase
      .from('users')
      .update({ 
        loyalty_points: newTotal,
        updated_at: new Date().toISOString()
      })
      .eq('id', userId);

    if (updateError) {
      return {
        success: false,
        error: 'Failed to update points: ' + updateError.message
      };
    }

    // TODO: Log the points transaction in a separate loyalty_transactions table
    console.log(`Updated loyalty points for user ${userId}: ${pointsToAdd} points (${reason || 'No reason'}). New total: ${newTotal}`);

    return {
      success: true,
      newTotal
    };
  } catch (error: any) {
    return {
      success: false,
      error: 'An error occurred: ' + error.message
    };
  }
}
