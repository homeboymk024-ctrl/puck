import {
  AppWindow,
  Camera,
  Code2,
  FileText,
  Folder,
  Globe,
  Mic,
  Pipette,
  Smartphone,
  Terminal,
} from 'lucide-react'

type Props = {
  source: string
  className?: string
}

export function SourceIcon({ source, className = 'source-icon' }: Props) {
  const lower = (source || '').trim().toLowerCase()

  if (lower.includes('figma')) {
    return (
      <svg className={className} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M6 2h2v4H6a2 2 0 0 1 0-4ZM8 2h2a2 2 0 0 1 0 4H8V2ZM6 6h2v4H6a2 2 0 0 1 0-4ZM6 10h2v2a2 2 0 1 1-4 0 2 2 0 0 1 2-2Z" />
        <circle cx="10" cy="8" r="2" />
      </svg>
    )
  }

  if (lower.includes('antigravity')) {
    return (
      <svg className={className} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M8 2.4 2.8 13.6h2.1l1.1-2.5h4l1.1 2.5h2.1L8 2.4Zm-1.2 6.8L8 6.3l1.2 2.9H6.8Z" />
      </svg>
    )
  }

  if (lower.includes('chrome')) {
    return (
      <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
        <circle cx="8" cy="8" r="5.6" />
        <circle cx="8" cy="8" r="2.2" />
        <path d="M8 5.8h5.2M6.1 9.1 3.5 4.7M9.9 9.1 7.3 13.5" />
      </svg>
    )
  }

  if (lower.includes('edge') || lower.includes('firefox') || lower.includes('opera') || lower.includes('brave')) {
    return <Globe size={12} className={className} strokeWidth={1.85} aria-hidden />
  }

  if (lower.includes('telegram')) {
    return (
      <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        <path d="M13.8 2.6 2.1 7.2l4.1 1.6 1.7 4.4 2.3-2.5 2.6 2 1-10.1Z" />
        <path d="M6.2 8.8 13.6 2.8" />
      </svg>
    )
  }

  if (lower.includes('discord')) {
    return (
      <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 4.6c1.9-.6 4.1-.6 6 0 1 1.8 1.4 4 1.1 6.1-.9.7-1.9 1.1-2.9 1.3l-.7-1.1a6 6 0 0 1-1 0L6.8 12c-1-.2-2-.6-2.9-1.3-.3-2.1.1-4.3 1.1-6.1Z" />
        <circle cx="6.2" cy="8.1" r="0.85" fill="currentColor" stroke="none" />
        <circle cx="9.8" cy="8.1" r="0.85" fill="currentColor" stroke="none" />
      </svg>
    )
  }

  if (lower.includes('spotify')) {
    return (
      <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" aria-hidden="true">
        <circle cx="8" cy="8" r="5.6" />
        <path d="M5.2 6.5c2-.5 4-.3 5.7.5M5.7 8.5c1.6-.4 3.2-.2 4.6.4M6.2 10.4c1.2-.3 2.4-.1 3.4.3" />
      </svg>
    )
  }

  if (lower.includes('cursor')) {
    return (
      <svg className={className} viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M8 1.9 13.3 5v6L8 14.1 2.7 11V5L8 1.9Z" stroke="currentColor" strokeWidth="1.35" strokeLinejoin="round" />
        <path d="M6.3 5.4 11.2 8 8.3 8.8 7.5 11.6 6.3 5.4Z" fill="currentColor" />
      </svg>
    )
  }

  if (lower.includes('vs code') || lower.includes('vscode') || lower === 'code') {
    return <Code2 size={12} className={className} strokeWidth={1.9} aria-hidden />
  }

  if (lower.includes('lightshot') || lower.includes('sharex') || lower.includes('snip') || lower.includes('снимок') || lower.includes('ножниц')) {
    return <Camera size={12} className={className} strokeWidth={1.85} aria-hidden />
  }

  if (lower.includes('проводник') || lower.includes('explorer')) {
    return <Folder size={12} className={className} strokeWidth={1.85} aria-hidden />
  }

  if (lower.includes('терминал') || lower.includes('powershell') || lower.includes('terminal') || lower.includes('командная')) {
    return <Terminal size={12} className={className} strokeWidth={1.85} aria-hidden />
  }

  if (lower.includes('пипетка')) {
    return <Pipette size={12} className={className} strokeWidth={1.85} aria-hidden />
  }

  if (lower.includes('iphone') || lower.includes('телефон') || lower.includes('android')) {
    return <Smartphone size={12} className={className} strokeWidth={1.85} aria-hidden />
  }

  if (lower.includes('голос')) {
    return <Mic size={12} className={className} strokeWidth={1.85} aria-hidden />
  }

  if (lower.includes('блокнот') || lower.includes('notepad') || lower.includes('word') || lower.includes('notion') || lower.includes('obsidian')) {
    return <FileText size={12} className={className} strokeWidth={1.85} aria-hidden />
  }

  return <AppWindow size={12} className={className} strokeWidth={1.85} aria-hidden />
}
