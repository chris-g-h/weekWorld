import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api.js'

const DbContext = createContext(null)

export function DbProvider({ children }) {
  const [db, setDb] = useState({ weapons: [], diets: [], options: [], mods: [] })
  const [mode, setMode] = useState('server')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const timer = useRef(null)

  const flash = useCallback((message) => {
    setNotice(message)
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setNotice(''), 2200)
  }, [])

  const refresh = useCallback(async () => {
    try {
      const data = await api.all()
      setDb({
        weapons: data.weapons || [],
        diets: data.diets || [],
        options: data.options || [],
        mods: data.mods || [],
      })
      setMode(api.getMode())
      setError('')
    } catch (err) {
      setError(err.message || '数据加载失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
    }
  }, [refresh])

  const mutate = useCallback(
    async (task, successMessage) => {
      setError('')
      try {
        await task()
        await refresh()
        if (successMessage) flash(successMessage)
        return true
      } catch (err) {
        setError(err.message || '操作失败')
        return false
      }
    },
    [refresh, flash]
  )

  const value = useMemo(
    () => ({
      db,
      mode,
      loading,
      error,
      notice,
      refresh,
      clearError: () => setError(''),
      createItem: (collection, payload) => mutate(() => api.create(collection, payload), '新增成功'),
      updateItem: (collection, id, payload) => mutate(() => api.update(collection, id, payload), '保存成功'),
      removeItem: (collection, id) => mutate(() => api.remove(collection, id), '已删除'),
      removeMany: (collection, ids) =>
        mutate(() => api.removeMany(collection, ids), `已批量删除 ${ids.length} 项`),
      optionsBy: (category) => db.options.filter((item) => item.category === category),
    }),
    [db, loading, error, notice, refresh, mutate]
  )

  return <DbContext.Provider value={value}>{children}</DbContext.Provider>
}

export function useDb() {
  const ctx = useContext(DbContext)
  if (!ctx) throw new Error('useDb 必须在 DbProvider 内部使用')
  return ctx
}