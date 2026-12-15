import { useEffect, useLayoutEffect, useState } from 'react'

const narrowScreen = window.matchMedia('(max-width: 1099px)')

export default function useSidebars(showDay) {
  const [compact, setCompact] = useState(narrowScreen.matches)
  const [drawer, setDrawer] = useState(showDay && narrowScreen.matches ? 'schedule' : '')
  const [panels, setPanels] = useState({ schedule: true, directory: true })

  useEffect(() => {
    const resize = () => {
      setCompact(narrowScreen.matches)
      setDrawer('')
    }
    narrowScreen.addEventListener('change', resize)
    return () => narrowScreen.removeEventListener('change', resize)
  }, [])

  useLayoutEffect(() => {
    if (!drawer) return
    const panel = document.getElementById(drawer)
    const focus = requestAnimationFrame(() => {
      if (!panel.contains(document.activeElement)) {
        const target = panel.querySelector('form:not([inert]) input') || panel
        target.focus({ preventScroll: true })
      }
    })
    return () => {
      cancelAnimationFrame(focus)
      requestAnimationFrame(() => {
        if (document.activeElement === document.body || panel.contains(document.activeElement)) {
          document.querySelector(`[aria-controls="${drawer}"]`)?.focus()
        }
      })
    }
  }, [drawer])

  const isOpen = name => compact ? drawer === name : panels[name]
  const showPanel = (name, visible = true) => {
    if (compact) setDrawer(visible ? name : '')
    else setPanels(current => ({ ...current, [name]: visible }))
  }
  return { compact, drawer, isOpen, showPanel, closeDrawer: () => setDrawer('') }
}
