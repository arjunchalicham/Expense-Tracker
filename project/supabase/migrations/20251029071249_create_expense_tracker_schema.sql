/*
  # Expense Tracker Database Schema

  ## Overview
  This migration creates the complete database schema for a multi-user expense tracking application
  with support for transactions, categories, and user preferences.

  ## New Tables
  
  ### 1. profiles
  - `id` (uuid, primary key) - References auth.users
  - `email` (text) - User email
  - `full_name` (text) - User's display name
  - `currency` (text) - Preferred currency (default: USD)
  - `theme` (text) - UI theme preference (light/dark)
  - `created_at` (timestamptz) - Account creation timestamp
  - `updated_at` (timestamptz) - Last profile update
  
  ### 2. categories
  - `id` (uuid, primary key) - Unique category identifier
  - `user_id` (uuid, foreign key) - Owner of the category
  - `name` (text) - Category name
  - `type` (text) - Either 'income' or 'expense'
  - `color` (text) - Hex color for UI display
  - `icon` (text) - Icon identifier
  - `is_default` (boolean) - System default categories
  - `created_at` (timestamptz) - Creation timestamp
  
  ### 3. transactions
  - `id` (uuid, primary key) - Unique transaction identifier
  - `user_id` (uuid, foreign key) - Transaction owner
  - `category_id` (uuid, foreign key) - Associated category
  - `amount` (decimal) - Transaction amount
  - `type` (text) - Either 'income' or 'expense'
  - `description` (text) - Optional transaction notes
  - `date` (date) - Transaction date
  - `created_at` (timestamptz) - Record creation timestamp
  - `updated_at` (timestamptz) - Last update timestamp

  ## Security
  
  ### Row Level Security (RLS)
  All tables have RLS enabled with the following policies:
  
  #### profiles table
  - Users can view only their own profile
  - Users can insert only their own profile
  - Users can update only their own profile
  
  #### categories table
  - Users can view only their own categories
  - Users can insert categories for themselves
  - Users can update only their own categories
  - Users can delete only their own categories
  
  #### transactions table
  - Users can view only their own transactions
  - Users can insert transactions for themselves
  - Users can update only their own transactions
  - Users can delete only their own transactions

  ## Indexes
  - Performance indexes on foreign keys and frequently queried columns
  - Composite indexes for common query patterns

  ## Notes
  - All monetary amounts use DECIMAL(10,2) for precision
  - Timestamps use timestamptz for timezone awareness
  - Default categories will be created for new users via trigger
*/

-- Create profiles table
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text,
  currency text DEFAULT 'USD',
  theme text DEFAULT 'light',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile"
  ON profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Create categories table
CREATE TABLE IF NOT EXISTS categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('income', 'expense')),
  color text DEFAULT '#3B82F6',
  icon text DEFAULT 'DollarSign',
  is_default boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own categories"
  ON categories FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own categories"
  ON categories FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own categories"
  ON categories FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own categories"
  ON categories FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Create transactions table
CREATE TABLE IF NOT EXISTS transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  category_id uuid REFERENCES categories(id) ON DELETE SET NULL,
  amount decimal(10, 2) NOT NULL,
  type text NOT NULL CHECK (type IN ('income', 'expense')),
  description text,
  date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own transactions"
  ON transactions FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own transactions"
  ON transactions FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own transactions"
  ON transactions FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own transactions"
  ON transactions FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_categories_user_id ON categories(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_category_id ON transactions(category_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON transactions(user_id, date DESC);

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_transactions_updated_at
  BEFORE UPDATE ON transactions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Function to create default categories for new users
CREATE OR REPLACE FUNCTION create_default_categories()
RETURNS TRIGGER AS $$
BEGIN
  -- Default expense categories
  INSERT INTO categories (user_id, name, type, color, icon, is_default) VALUES
    (NEW.id, 'Food & Dining', 'expense', '#EF4444', 'Utensils', true),
    (NEW.id, 'Transportation', 'expense', '#F59E0B', 'Car', true),
    (NEW.id, 'Shopping', 'expense', '#EC4899', 'ShoppingBag', true),
    (NEW.id, 'Entertainment', 'expense', '#8B5CF6', 'Tv', true),
    (NEW.id, 'Bills & Utilities', 'expense', '#6366F1', 'FileText', true),
    (NEW.id, 'Healthcare', 'expense', '#10B981', 'Heart', true),
    (NEW.id, 'Other Expenses', 'expense', '#6B7280', 'MoreHorizontal', true);
  
  -- Default income categories
  INSERT INTO categories (user_id, name, type, color, icon, is_default) VALUES
    (NEW.id, 'Salary', 'income', '#10B981', 'Briefcase', true),
    (NEW.id, 'Freelance', 'income', '#3B82F6', 'Laptop', true),
    (NEW.id, 'Investments', 'income', '#F59E0B', 'TrendingUp', true),
    (NEW.id, 'Other Income', 'income', '#6B7280', 'DollarSign', true);
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to create default categories when profile is created
CREATE TRIGGER create_default_categories_trigger
  AFTER INSERT ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION create_default_categories();