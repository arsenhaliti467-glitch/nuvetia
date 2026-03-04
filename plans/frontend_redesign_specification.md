# B2B Nuvetia Frontend Redesign Specification

## Document Overview

This specification defines the design system and component standards for the B2B Nuvetia frontend redesign. It establishes a cohesive visual language, accessibility standards, and implementation guidelines for building a professional B2B admin interface.

**Version:** 1.0  
**Created:** 2026-03-02  
**Status:** Active

---

## 1. Design Principles

The redesigned B2B Nuvetia frontend will adhere to these core principles:

- **Professionalism**: Clean, trustworthy aesthetics suitable for B2B environments
- **Consistency**: Unified design tokens applied throughout the application
- **Accessibility**: WCAG AA compliant with inclusive design practices
- **Performance**: Optimized for speed and efficiency
- **Responsiveness**: Seamless experience across all device sizes

---

## 2. Color Palette

### 2.1 Light Mode Colors

| Token | Hex Code | Usage |
|-------|----------|-------|
| `primary-50` | #eff6ff | Primary backgrounds, hover states |
| `primary-100` | #dbeafe | Card backgrounds, subtle highlights |
| `primary-200` | #bfdbfe | Secondary backgrounds |
| `primary-300` | #93c5fd | Disabled states, borders |
| `primary-400` | #60a5fa | Active states, focus rings |
| `primary-500` | #3b82f6 | Primary buttons, links |
| `primary-600` | #2563eb | Primary hover states |
| `primary-700` | #1d4ed8 | Pressed states |
| `primary-800` | #1e40af | Primary text on light backgrounds |
| `primary-900` | #1e3a8a | Headers, emphasis |

### 2.2 Primary, Secondary & Accent Colors

| Token | Hex Code | Usage |
|-------|----------|-------|
| `primary` | #3b82f6 | Primary actions, links, highlights |
| `primary-dark` | #1e40af | Primary text, emphasis |
| `secondary` | #475569 | Secondary text, icons |
| `secondary-light` | #64748b | Muted text, placeholders |
| `accent` | #059669 | Success states, positive indicators |
| `accent-light` | #10b981 | Success hover states |
| `warning` | #d97706 | Warning states, caution indicators |
| `warning-light` | #f59e0b | Warning hover states |
| `danger` | #e11d48 | Error states, destructive actions |
| `danger-light` | #f43f5e | Error hover states |

### 2.3 Background Colors

| Token | Hex Code | Usage |
|-------|----------|-------|
| `bg-primary` | #ffffff | Main content background |
| `bg-secondary` | #f8fafc | Card backgrounds, sections |
| `bg-tertiary` | #f1f5f9 | Alternate row backgrounds |
| `bg-muted` | #f6f7f8 | Page backgrounds |

### 2.4 Text Colors

| Token | Hex Code | Usage |
|-------|----------|-------|
| `text-primary` | #0f172a | Main text, headings |
| `text-secondary` | #334155 | Body text, descriptions |
| `text-muted` | #64748b | Labels, hints, metadata |
| `text-inverse` | #ffffff | Text on dark backgrounds |

### 2.5 Border Colors

| Token | Hex Code | Usage |
|-------|----------|-------|
| `border-default` | #e2e8f0 | Default borders |
| `border-muted` | #f1f5f9 | Subtle borders |
| `border-focus` | #3b82f6 | Focus ring color |

### 2.6 Dark Mode Colors

| Token | Hex Code | Usage |
|-------|----------|-------|
| `dark-bg-primary` | #0f172a | Main background |
| `dark-bg-secondary` | #1e293b | Card backgrounds |
| `dark-bg-tertiary` | #334155 | Elevated surfaces |
| `dark-text-primary` | #f8fafc | Main text |
| `dark-text-secondary` | #cbd5e1 | Secondary text |
| `dark-border` | #334155 | Borders |

### 2.7 Tailwind Config Extension

Add the following to `tailwind.config.js`:

```javascript
module.exports = {
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a',
          DEFAULT: '#3b82f6',
          dark: '#1e40af',
        },
        secondary: {
          DEFAULT: '#475569',
          light: '#64748b',
        },
        accent: {
          DEFAULT: '#059669',
          light: '#10b981',
        },
        warning: {
          DEFAULT: '#d97706',
          light: '#f59e0b',
        },
        danger: {
          DEFAULT: '#e11d48',
          light: '#f43f5e',
        },
      },
    },
  },
}
```

---

## 3. Typography

### 3.1 Font Family

**Primary Font:** Inter (Google Fonts)  
**Fallback:** system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif

```html
<!-- Add to HTML head -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
```

```css
/* CSS */
body {
  font-family: 'Inter', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}
```

### 3.2 Font Weight Scale

| Token | Weight | Usage |
|-------|--------|-------|
| `font-normal` | 400 | Body text, descriptions |
| `font-medium` | 500 | Labels, navigation |
| `font-semibold` | 600 | Headings, emphasis |
| `font-bold` | 700 | Strong emphasis, CTAs |

**Important:** Remove all instances of `font-black` throughout the codebase. Replace with `font-semibold` or `font-bold` as appropriate.

### 3.3 Typography Scale

| Element | Size | Line Height | Weight | Tailwind Class |
|---------|------|-------------|--------|----------------|
| h1 | 2.5rem (40px) | 1.2 | 700 | `text-4xl font-bold` |
| h2 | 2rem (32px) | 1.25 | 600 | `text-3xl font-semibold` |
| h3 | 1.5rem (24px) | 1.3 | 600 | `text-2xl font-semibold` |
| h4 | 1.25rem (20px) | 1.4 | 600 | `text-xl font-semibold` |
| h5 | 1.125rem (18px) | 1.5 | 500 | `text-lg font-medium` |
| Body | 1rem (16px) | 1.6 | 400 | `text-base font-normal` |
| Small | 0.875rem (14px) | 1.5 | 400 | `text-sm font-normal` |
| Caption | 0.75rem (12px) | 1.4 | 400 | `text-xs font-normal` |

### 3.4 Typography Usage Examples

```tsx
// Headings
<h1 className="text-4xl font-bold text-slate-900">Page Title</h1>
<h2 className="text-3xl font-semibold text-slate-800">Section Title</h2>
<h3 className="text-2xl font-semibold text-slate-800">Subsection</h3>
<h4 className="text-xl font-semibold text-slate-700">Card Title</h4>

// Body text
<p className="text-base font-normal text-slate-600 leading-relaxed">
  Main content goes here with proper line height for readability.
</p>

// Labels (consistent tracking, no arbitrary values)
<label className="text-sm font-medium text-slate-700">Input Label</label>
<span className="text-xs font-normal text-slate-500">Helper text</span>
```

### 3.5 Removing Font-Black Usage

Search and replace throughout the codebase:

```
font-black → font-semibold (for headings)
font-black → font-medium (for emphasis in body)
font-black → font-bold (for buttons and CTAs)
```

---

## 4. Spacing System

### 4.1 Base Unit

All spacing values are based on an 8px grid system.

### 4.2 Spacing Scale

| Token | Value | Pixels | Tailwind Class | Usage |
|-------|-------|--------|----------------|-------|
| `space-xs` | 0.25rem | 4px | `space-1` | Icon padding, tight spacing |
| `space-sm` | 0.5rem | 8px | `space-2` | Inline elements, badges |
| `space-md` | 1rem | 16px | `space-4` | Standard padding |
| `space-lg` | 1.5rem | 24px | `space-6` | Section spacing |
| `space-xl` | 2rem | 32px | `space-8` | Large gaps |
| `space-2xl` | 3rem | 48px | `space-12` | Page sections |

### 4.3 Component Spacing Standards

```tsx
// Card padding - use consistently
<div className="p-6">...</div>  // Standard card
<div className="p-4">...</div>  // Compact card

// Button padding - consistent throughout
<button className="px-4 py-2">Small</button>
<button className="px-6 py-3">Medium</button>
<button className="px-8 py-4">Large</button>

// Input padding
<input className="px-4 py-2" />  // Standard input

// Section margins
<section className="mb-6">...</section>  // Standard section
<section className="mb-8">...</section>  // Large section
```

---

## 5. Border Radius

### 5.1 Radius Scale

| Token | Value | Tailwind Class | Usage |
|-------|-------|----------------|-------|
| `rounded-sm` | 4px | `rounded-sm` | Small elements, badges |
| `rounded-md` | 8px | `rounded-md` | Buttons, inputs |
| `rounded-lg` | 12px | `rounded-lg` | Cards, modals |
| `rounded-xl` | 16px | `rounded-xl` | Large cards |
| `rounded-full` | 9999px | `rounded-full` | Pills, avatars |

### 5.2 Usage Guidelines

```tsx
// Buttons - use consistently
<button className="rounded-md">Action</button>

// Cards
<div className="rounded-lg shadow-sm">...</div>

// Inputs
<input className="rounded-md border" />

// Badges
<span className="rounded-full">Badge</span>

// Avatars
<img className="rounded-full" />
```

---

## 6. Component Specifications

### 6.1 Cards

```tsx
// Standard Card
<div className="bg-white rounded-lg shadow-sm border border-slate-200 p-6">
  <h3 className="text-lg font-semibold text-slate-800 mb-2">Card Title</h3>
  <p className="text-slate-600">Card content goes here.</p>
</div>

// Elevated Card
<div className="bg-white rounded-lg shadow-md border border-slate-100 p-6">
  ...
</div>

// Compact Card
<div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4">
  ...
</div>
```

### 6.2 Buttons

#### Primary Button
```tsx
<button className="inline-flex items-center justify-center px-6 py-3 
  bg-primary-500 text-white font-medium rounded-md 
  hover:bg-primary-600 active:bg-primary-700 
  focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2
  disabled:opacity-50 disabled:cursor-not-allowed
  transition-colors duration-200">
  Button Text
</button>
```

#### Secondary Button
```tsx
<button className="inline-flex items-center justify-center px-6 py-3 
  bg-white text-slate-700 font-medium rounded-md 
  border border-slate-300
  hover:bg-slate-50 active:bg-slate-100
  focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2
  disabled:opacity-50 disabled:cursor-not-allowed
  transition-colors duration-200">
  Button Text
</button>
```

#### Danger Button
```tsx
<button className="inline-flex items-center justify-center px-6 py-3 
  bg-danger text-white font-medium rounded-md 
  hover:bg-danger-light active:bg-danger/90
  focus:outline-none focus:ring-2 focus:ring-danger focus:ring-offset-2
  transition-colors duration-200">
  Delete
</button>
```

#### Button Sizes
```tsx
// Small
<button className="px-3 py-1.5 text-sm">Small</button>

// Medium (default)
<button className="px-4 py-2 text-base">Medium</button>

// Large
<button className="px-6 py-3 text-lg">Large</button>
```

### 6.3 Form Inputs

#### Text Input
```tsx
<div className="space-y-1.5">
  <label htmlFor="input-id" className="block text-sm font-medium text-slate-700">
    Label Text
  </label>
  <input
    type="text"
    id="input-id"
    className="block w-full px-4 py-2 
      bg-white border border-slate-300 rounded-md
      text-slate-900 placeholder-slate-400
      focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500
      disabled:bg-slate-100 disabled:cursor-not-allowed
      transition-colors duration-200"
    placeholder="Placeholder text"
  />
  <p className="text-sm text-slate-500">Helper text goes here.</p>
</div>
```

#### Select Input
```tsx
<select
  id="select-id"
  className="block w-full px-4 py-2 
    bg-white border border-slate-300 rounded-md
    text-slate-900
    focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500
    disabled:bg-slate-100 disabled:cursor-not-allowed">
  <option value="">Select an option</option>
  <option value="1">Option 1</option>
</select>
```

#### Textarea
```tsx
<textarea
  id="textarea-id"
  rows={4}
  className="block w-full px-4 py-2 
    bg-white border border-slate-300 rounded-md
    text-slate-900 placeholder-slate-400
    focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-primary-500
    resize-none"
/>
```

### 6.4 Tables

#### Standard Table
```tsx
<div className="overflow-x-auto border border-slate-200 rounded-lg">
  <table className="min-w-full divide-y divide-slate-200">
    <thead className="bg-slate-50">
      <tr>
        <th scope="col" className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
          Header 1
        </th>
        <th scope="col" className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
          Header 2
        </th>
        <th scope="col" className="px-6 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wider">
          Header 3
        </th>
      </tr>
    </thead>
    <tbody className="bg-white divide-y divide-slate-200">
      <tr className="hover:bg-slate-50">
        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700">Cell 1</td>
        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700">Cell 2</td>
        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700">Cell 3</td>
      </tr>
      <tr className="bg-slate-50 hover:bg-slate-100">
        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700">Cell 1</td>
        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700">Cell 2</td>
        <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700">Cell 3</td>
      </tr>
    </tbody>
  </table>
</div>
```

#### Responsive Table (No horizontal scroll required)
```tsx
// For smaller screens, use a card-based layout
<div className="space-y-4 lg:hidden">
  {data.map((item) => (
    <div className="bg-white rounded-lg shadow-sm border border-slate-200 p-4">
      <div className="flex justify-between items-center mb-2">
        <span className="font-medium text-slate-800">{item.title}</span>
        <Badge variant="primary">{item.status}</Badge>
      </div>
      <p className="text-sm text-slate-600">{item.description}</p>
    </div>
  ))}
</div>
```

### 6.5 Badges

```tsx
// Success Badge
<span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
  Active
</span>

// Warning Badge
<span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
  Pending
</span>

// Danger Badge
<span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
  Inactive
</span>

// Info Badge
<span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
  New
</span>

// Neutral Badge
<span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-800">
  Draft
</span>
```

### 6.6 Alerts

```tsx
// Success Alert
<div className="rounded-md bg-green-50 border border-green-200 p-4">
  <div className="flex">
    <svg className="h-5 w-5 text-green-400" fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
    </svg>
    <div className="ml-3">
      <p className="text-sm font-medium text-green-800">Success message here.</p>
    </div>
  </div>
</div>

// Error Alert
<div className="rounded-md bg-red-50 border border-red-200 p-4">
  <div className="flex">
    <svg className="h-5 w-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
      <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
    </svg>
    <div className="ml-3">
      <p className="text-sm font-medium text-red-800">Error message here.</p>
    </div>
  </div>
</div>
```

---

## 7. Navigation

### 7.1 Responsive Header

```tsx
// Header Component Structure
<header className="sticky top-0 z-50 bg-white border-b border-slate-200 shadow-sm">
  <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
    <div className="flex justify-between items-center h-16">
      {/* Logo */}
      <div className="flex-shrink-0 flex items-center">
        <img src="/logo.svg" alt="Nuvetia" className="h-8" />
      </div>

      {/* Desktop Navigation */}
      <nav className="hidden md:flex space-x-8" aria-label="Main navigation">
        <a href="/dashboard" className="text-slate-600 hover:text-slate-900 font-medium">
          Dashboard
        </a>
        <a href="/catalog" className="text-slate-600 hover:text-slate-900 font-medium">
          Catalog
        </a>
        <a href="/orders" className="text-slate-600 hover:text-slate-900 font-medium">
          Orders
        </a>
        <a href="/inventory" className="text-slate-600 hover:text-slate-900 font-medium">
          Inventory
        </a>
      </nav>

      {/* User Menu & Mobile Toggle */}
      <div className="flex items-center space-x-4">
        {/* User dropdown (desktop) */}
        <div className="hidden md:block">
          <UserDropdown />
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          className="md:hidden p-2 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100"
          aria-controls="mobile-menu"
          aria-expanded="false"
          aria-label="Toggle navigation menu"
          onClick={() => setIsOpen(!isOpen)}
        >
          {isOpen ? (
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>
      </div>
    </div>
  </div>

  {/* Mobile Menu */}
  <div className={`md:hidden ${isOpen ? 'block' : 'hidden'}`} id="mobile-menu">
    <div className="px-2 pt-2 pb-3 space-y-1 bg-white border-t border-slate-200">
      <a href="/dashboard" className="block px-3 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-md">
        Dashboard
      </a>
      <a href="/catalog" className="block px-3 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-md">
        Catalog
      </a>
      <a href="/orders" className="block px-3 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-md">
        Orders
      </a>
      <a href="/inventory" className="block px-3 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-md">
        Inventory
      </a>
    </div>
  </div>
</header>
```

### 7.2 Unified Admin/Customer Header

The header should be consistent across both admin and customer modes. Use a role-based approach:

```tsx
// Determine header based on user role
const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';

<Header 
  user={user}
  isAdmin={isAdmin}
  // Shared styling for both modes
  className="bg-white border-b border-slate-200"
/>
```

### 7.3 Breadcrumb Navigation

```tsx
<nav aria-label="Breadcrumb" className="flex">
  <ol className="flex items-center space-x-2">
    <li>
      <a href="/" className="text-slate-500 hover:text-slate-700">
        <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
          <path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" />
        </svg>
        <span className="sr-only">Home</span>
      </a>
    </li>
    <li className="flex items-center">
      <svg className="h-5 w-5 text-slate-400" fill="currentColor" viewBox="0 0 20 20">
        <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
      </svg>
      <a href="/products" className="ml-2 text-sm font-medium text-slate-500 hover:text-slate-700">
        Products
      </a>
    </li>
    <li className="flex items-center">
      <svg className="h-5 w-5 text-slate-400" fill="currentColor" viewBox="0 0 20 20">
        <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
      </svg>
      <span className="ml-2 text-sm font-medium text-slate-900" aria-current="page">
        Product Details
      </span>
    </li>
  </ol>
</nav>
```

---

## 8. Accessibility

### 8.1 Skip Navigation Link

Add immediately after the opening `<body>` tag:

```tsx
<a
  href="#main-content"
  className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 
    focus:z-50 focus:px-4 focus:py-2 focus:bg-primary-600 focus:text-white 
    focus:rounded-md focus:outline-none focus:ring-2 focus:ring-primary-300"
>
  Skip to main content
</a>
```

### 8.2 ARIA Labels

```tsx
// Icon-only buttons
<button
  aria-label="Edit product"
  className="p-2 text-slate-500 hover:text-slate-700"
>
  <svg aria-hidden="true" className="h-5 w-5" fill="currentColor" viewBox="0 0 20 20">
    <!-- Icon content -->
  </svg>
</button>

// Form inputs with associated labels
<input
  id="email"
  aria-describedby="email-description"
  aria-required="true"
/>
<p id="email-description" className="text-sm text-slate-500">
  We'll use this email for order notifications.
</p>
```

### 8.3 Status Indicators (Color + Icon)

Never use color alone to convey status:

```tsx
// Bad - color only
<span className="text-red-600">Inactive</span>

// Good - color + text
<span className="inline-flex items-center text-red-600">
  <svg className="h-4 w-4 mr-1" fill="currentColor" viewBox="0 0 20 20">
    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
  </svg>
  Inactive
</span>

// Good - color + icon (no text)
<span className="inline-flex items-center" aria-label="Status: inactive">
  <span className="h-2 w-2 rounded-full bg-red-500 mr-2" aria-hidden="true"></span>
  <span className="sr-only">Inactive</span>
</span>
```

### 8.4 Focus States

```tsx
// Ensure visible focus on all interactive elements
*:focus-visible {
  outline: 2px solid #3b82f6;
  outline-offset: 2px;
}

// Or with Tailwind
<button className="focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2">
  Action
</button>
```

### 8.5 Color Contrast

Ensure all text meets WCAG AA standards (minimum 4.5:1 for normal text, 3:1 for large text):

- **Primary text (#0f172a)**: Passes on white background
- **Secondary text (#334155)**: Passes on white background
- **Muted text (#64748b)**: Borderline - avoid for important content
- **Primary-600 (#2563eb)**: Passes on white background

---

## 9. Responsive Design

### 9.1 Breakpoints

| Breakpoint | Width | Tailwind | Usage |
|------------|-------|----------|-------|
| Small | 640px | `sm:` | Large phones |
| Medium | 768px | `md:` | Tablets |
| Large | 1024px | `lg:` | Small laptops |
| Extra Large | 1280px | `xl:` | Desktops |
| 2XL | 1536px | `2xl:` | Large screens |

### 9.2 Responsive Patterns

```tsx
// Mobile-first approach
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
  {/* Cards stack on mobile, grid on larger screens */}
</div>

// Hide on mobile, show on desktop
<div className="hidden md:block">Desktop only content</div>

// Show on mobile, hide on desktop
<div className="md:hidden">Mobile only content</div>
```

### 9.3 Responsive Tables

```tsx
// Solution 1: Horizontal scroll with proper wrapper
<div className="overflow-x-auto">
  <table className="min-w-full">...</table>
</div>

// Solution 2: Card layout on mobile
<div className="lg:table">
  <div className="lg:table-row-group">
    {items.map(item => (
      <div className="lg:table-row">
        <div className="lg:table-cell">Data</div>
      </div>
    ))}
  </div>
</div>
```

---

## 10. Performance Optimization

### 10.1 Font Loading

```html
<link rel="preload" href="/fonts/inter-var.woff2" as="font" type="font/woff2" crossorigin>
```

```css
/* Use font-display: swap for faster text rendering */
@font-face {
  font-family: 'Inter';
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url('/fonts/inter-var.woff2') format('woff2');
}
```

### 10.2 Image Optimization

```tsx
// Use Next.js Image or similar optimization
import Image from 'next/image';

<Image
  src="/product-image.jpg"
  alt="Product description"
  width={400}
  height={400}
  loading="lazy"
  className="rounded-lg"
/>
```

### 10.3 Code Splitting

```tsx
// Lazy load components
const HeavyChart = lazy(() => import('./components/HeavyChart'));

function Dashboard() {
  return (
    <Suspense fallback={<ChartSkeleton />}>
      <HeavyChart />
    </Suspense>
  );
}
```

---

## 11. Migration Checklist

Use this checklist when migrating existing components to the new design system:

### Colors
- [ ] Replace `#137fec` with `primary-500` or `primary-600`
- [ ] Replace `#ff8800` with `warning` colors or remove if not needed
- [ ] Replace `#4c739a` with `text-muted` or `secondary`
- [ ] Replace `#f6f7f8` with `bg-tertiary` or `bg-muted`
- [ ] Replace `#101922` with dark mode colors

### Typography
- [ ] Remove all `font-black` instances
- [ ] Add proper heading hierarchy (h1-h6)
- [ ] Fix label typography - remove `tracking-widest` and `tracking-[0.2em]`
- [ ] Use consistent font weights (400, 500, 600, 700)

### Spacing
- [ ] Standardize padding: use `p-4` or `p-6` consistently
- [ ] Remove arbitrary spacing values like `px-6 py-4` in favor of standard scale

### Border Radius
- [ ] Standardize to `rounded-md` for buttons and inputs
- [ ] Use `rounded-lg` for cards
- [ ] Remove `rounded-2xl` and `rounded-3xl` unless specifically needed

### Components
- [ ] Update all buttons to use consistent padding and hover states
- [ ] Add focus rings to all interactive elements
- [ ] Update form inputs with proper labels and error states
- [ ] Add badges for status indicators

### Navigation
- [ ] Implement mobile hamburger menu
- [ ] Unify admin and customer header styling
- [ ] Add breadcrumbs for deep navigation

### Accessibility
- [ ] Add skip navigation link
- [ ] Add ARIA labels to icon-only buttons
- [ ] Add icons to status indicators
- [ ] Verify color contrast ratios
- [ ] Ensure proper heading hierarchy

---

## 12. Implementation Priority

### Phase 1: Foundation (Week 1)
1. Update Tailwind configuration
2. Create design tokens
3. Update typography system
4. Replace color references

### Phase 2: Components (Week 2)
1. Update button components
2. Update form inputs
3. Update cards and containers
4. Create badge components

### Phase 3: Navigation (Week 3)
1. Implement responsive header
2. Add mobile navigation
3. Unify header styling
4. Add breadcrumbs

### Phase 4: Accessibility (Week 4)
1. Add skip links
2. Add ARIA labels
3. Update status indicators
4. Test with screen readers

### Phase 5: Polish (Week 5)
1. Review all pages
2. Fix edge cases
3. Performance optimization
4. Documentation updates

---

## 13. Related Documents

- [Color Token Reference](./color-tokens.md)
- [Component Library](./component-library.md)
- [Accessibility Guidelines](./accessibility-guidelines.md)
- [Migration Scripts](./migration-scripts.md)
