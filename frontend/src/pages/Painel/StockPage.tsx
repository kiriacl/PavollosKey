import { useCallback, useState } from 'react'
import { OperationForm } from '../../components/ui/OperationForm'
import { ReadResult } from '../../components/ui/ReadResult'
import { useAsyncData } from '../../hooks/useAsyncData'
import { createMaterial, createMovement, listMaterials, listMovements, type Material } from '../../services/workshop'
import { formatTimestamp } from '../../utils/dates'

const quantityLimit = 1_000_000_000

export function StockPage() {
  const materials = useAsyncData(listMaterials)
  const [selectedId, setSelectedId] = useState('')
  const [notice, setNotice] = useState('')

  return <div className="operation-grid">
    <section className="dashboard-card operation-card">
      <h2>Cadastrar material</h2>
      <OperationForm label="Cadastrar material" run={async (data) => {
        const saved = await createMaterial({
          codigo: String(data.get('codigo')), nome: String(data.get('nome')),
          unidade: String(data.get('unidade')), minimo: Number(data.get('minimo')),
        })
        setSelectedId(saved.id)
        setNotice('Material cadastrado.')
        materials.retry()
      }}>
        <label>Código<input name="codigo" maxLength={40} required /></label>
        <label>Nome<input name="nome" maxLength={120} required /></label>
        <label>Unidade<input name="unidade" maxLength={30} defaultValue="un" required /></label>
        <label>Quantidade mínima<input name="minimo" type="number" min={0} max={quantityLimit} step={1} defaultValue={0} required /></label>
      </OperationForm>
    </section>
    <section className="dashboard-card operation-card">
      <h2>Materiais e saldos</h2>
      <p role="status">{notice}</p>
      <ReadResult query={materials} name="os materiais">
        {(items) => {
          if (!items.length) return <p>Nenhum material cadastrado.</p>
          const selected = items.find((item) => item.id === selectedId)
          return <>
            <label className="operation-select">Material<select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
              <option value="">Selecione um material</option>
              {items.map((item) => <option key={item.id} value={item.id}>
                {item.codigo} · {item.nome} · {item.quantidade} {item.unidade}{item.quantidade <= item.minimo ? ' · Estoque baixo' : ''}
              </option>)}
            </select></label>
            {selected && <MaterialDetails key={selected.id} material={selected} onMovement={(saldo) => {
              materials.updateData((current) => current.map((item) => item.id === selected.id ? { ...item, quantidade: saldo } : item))
              setNotice('Movimentação registrada.')
            }} />}
          </>
        }}
      </ReadResult>
    </section>
  </div>
}

function MaterialDetails({ material, onMovement }: { material: Material; onMovement: (saldo: number) => void }) {
  const loadMovements = useCallback((signal: AbortSignal) => listMovements(material.id, signal), [material.id])
  const movements = useAsyncData(loadMovements)
  return <>
    <h3>{material.nome}</h3>
    <p>Saldo: {material.quantidade} {material.unidade} · Mínimo: {material.minimo} {material.unidade}</p>
    {material.quantidade <= material.minimo && <p>Estoque baixo</p>}
    <OperationForm label="Registrar movimentação" run={async (data) => {
      const saved = await createMovement(material.id, {
        tipo: data.get('tipo') === 'saida' ? 'saida' : 'entrada',
        quantidade: Number(data.get('quantidade')), motivo: String(data.get('motivo')),
      })
      onMovement(saved.saldo)
      movements.retry()
    }}>
      <label>Tipo<select name="tipo"><option value="entrada">Entrada</option><option value="saida">Saída</option></select></label>
      <label>Quantidade<input name="quantidade" type="number" min={1} max={quantityLimit} step={1} required /></label>
      <label>Motivo<input name="motivo" maxLength={500} required /></label>
    </OperationForm>
    <h3>Histórico de movimentações</h3>
    <ReadResult query={movements} name="as movimentações">
      {(items) => items.length === 0 ? <p>Nenhuma movimentação registrada.</p> : (
        <ul className="operation-list">
          {items.map((item) => <li key={item.id}>
            <strong>{item.tipo === 'entrada' ? 'Entrada' : 'Saída'} · {item.quantidade} {material.unidade}</strong>
            <p>{formatTimestamp(item.criado_em)} · Saldo após a operação: {item.saldo}</p>
            <p>{item.motivo}</p>
          </li>)}
        </ul>
      )}
    </ReadResult>
  </>
}
