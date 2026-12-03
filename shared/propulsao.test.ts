import { describe, it, expect } from 'vitest'
import { ehPlugin } from './propulsao'

describe('ehPlugin: hibrido plug-in pelo nome', () => {
  it('TFSIe da Audi, PHEV e Plug-in sao plug-in', () => {
    expect(ehPlugin('Q5 SB Perf. 2.0 TFSIe S.Tr. Qt (Hib.)')).toBe(true)
    expect(ehPlugin('Q5 SB P BLACK. 2.0 TFSIE S.TR. QT (HIB.)')).toBe(true)
    expect(ehPlugin('I/LR VELAR PHEVSRDYN')).toBe(false) // PHEV colado no nome do cadastro nao e palavra solta
    expect(ehPlugin('Range Rover Velar P400e PHEV')).toBe(true)
    expect(ehPlugin('XC60 Recharge Plug-in 2.0')).toBe(true)
  })

  it('TFSI comum, hibrido sem plug-in no nome e eletrico nao sao plug-in', () => {
    expect(ehPlugin('Q5 Sportback S-Line 2.0 TFSI Quattro S-tronic')).toBe(false)
    expect(ehPlugin('A3 Sportback S-Line 2.0 TFSI S-Tro./Hib.')).toBe(false)
    expect(ehPlugin('Corolla Cross XRX Hybrid 1.8')).toBe(false)
    expect(ehPlugin('E-TRON Sportback Perf. Aut. (Elétrico)')).toBe(false)
    expect(ehPlugin(null, undefined, '')).toBe(false)
  })
})
