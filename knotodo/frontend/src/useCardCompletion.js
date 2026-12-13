import { useRef } from 'react'
import { setCardCompletion } from './api/client'

function preview(card, { done, itemId }) {
  if (!card.checklist.length) return { ...card, completed: done }
  const checklist = card.checklist.map(item => (
    itemId === undefined || item.id === itemId ? { ...item, done } : item
  ))
  const count = checklist.filter(item => item.done).length
  return { ...card, checklist, checklist_done: count, completed: count === checklist.length }
}

export default function useCardCompletion(setBoardView, setError) {
  const queues = useRef(new Map())

  function display(card, pending) {
    const next = pending.reduce(preview, card)
    setBoardView(view => {
      if (view.board?.id !== card.board_id) return view
      const lanes = view.lanes.map(lane => lane.id !== card.lane_id ? lane : {
        ...lane,
        cards: lane.cards.map(item => item.id === card.id ? next : item),
      })
      return { ...view, lanes }
    })
  }

  // Display each click immediately. Serialize writes per card, replaying later
  // clicks over the last confirmed state even if one of the requests fails.
  async function flush(queue) {
    while (queue.pending.length) {
      const { done, itemId } = queue.pending[0]
      try {
        const result = await setCardCompletion(queue.saved.id, done, itemId)
        queue.saved = result.item
      } catch (error) {
        setError(`「${queue.saved.title}」勾选未保存。${error.message}`)
      }
      queue.pending.shift()
      display(queue.saved, queue.pending)
    }
    queues.current.delete(queue.saved.id)
  }

  function toggle(card, done, itemId) {
    setError('')
    const queue = queues.current.get(card.id) || { saved: card, pending: [] }
    queue.pending.push({ done, itemId })
    display(queue.saved, queue.pending)
    if (!queue.request) {
      queues.current.set(card.id, queue)
      queue.request = flush(queue)
    }
  }

  function waitForChecks() {
    return Promise.all([...queues.current.values()].map(queue => queue.request))
  }

  return { toggle, waitForChecks, pendingCheck: id => queues.current.get(id)?.request }
}
