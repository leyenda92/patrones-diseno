//Sistema completo de gestión de tareas usando múltiples patrones de diseño
//Gestor principal
class GestorTareas {
  constructor() {
    if (GestorTareas.instancia) {
      return GestorTareas.instancia;
    }

    this.tareas = new Map();
    this.siguienteId = 1;
    this.observadores = new Set();
    this.historialComandos = [];
    this.indiceComandoActual = -1;
    GestorTareas.instancia = this;
  }

  suscribir(observador) {
    this.observadores.add(observador);
  }

  desuscribir(observador) {
    this.observadores.delete(observador);
  }

  notificar(evento, datos) {
    this.observadores.forEach(observador => {
      try {
        observador.notificar(evento, datos);
      } catch (error) {
        console.error('Error en observador:', error);
      }
    });
  }

  crearTarea(tipo, datos) {
    const fabrica = new FabricaTareas();
    const tarea = fabrica.crearTarea(tipo, {
      id: this.siguienteId++,
      ...datos,
      fechaCreacion: new Date()
    });

    this.tareas.set(tarea.id, tarea);
    this.notificar('tarea_creada', tarea);
    return tarea;
  }

  obtenerTarea(id) {
    return this.tareas.get(id);
  }

  actualizarTarea(id, cambios) {
    const tarea = this.tareas.get(id);
    if (tarea) {
      Object.assign(tarea, cambios);
      this.notificar('tarea_actualizada', tarea);
      return true;
    }
    return false;
  }

  eliminarTarea(id) {
    const tarea = this.tareas.get(id);
    if (tarea) {
      this.tareas.delete(id);
      this.notificar('tarea_eliminada', tarea);
      return true;
    }
    return false;
  }

  obtenerTareas(filtro = {}) {
    let tareas = Array.from(this.tareas.values());

    if (filtro.completada !== undefined) {
      tareas = tareas.filter(t => t.completada === filtro.completada);
    }

    if (filtro.prioridad) {
      tareas = tareas.filter(t => t.prioridad === filtro.prioridad);
    }

    if (filtro.tipo) {
      tareas = tareas.filter(t => t.tipo === filtro.tipo);
    }

    return tareas;
  }

  obtenerEstadisticas() {
    const tareas = Array.from(this.tareas.values());
    return {
      total: tareas.length,
      completadas: tareas.filter(t => t.completada).length,
      pendientes: tareas.filter(t => !t.completada).length,
      porTipo: tareas.reduce((acc, t) => {
        acc[t.tipo] = (acc[t.tipo] || 0) + 1;
        return acc;
      }, {}),
      porPrioridad: tareas.reduce((acc, t) => {
        acc[t.prioridad] = (acc[t.prioridad] || 0) + 1;
        return acc;
      }, {})
    };
  }

  ejecutarComando(comando) {
    this.historialComandos = this.historialComandos.slice(0, this.indiceComandoActual + 1);
    
    comando.ejecutar();
    this.historialComandos.push(comando);
    this.indiceComandoActual++;
  }

  undo() {
    if (this.indiceComandoActual >= 0) {
      const comando = this.historialComandos[this.indiceComandoActual];
      comando.deshacer();
      this.indiceComandoActual--;
      return true;
    }
    return false;
  }

  redo() {
    if (this.indiceComandoActual < this.historialComandos.length - 1) {
      this.indiceComandoActual++;
      const comando = this.historialComandos[this.indiceComandoActual];
      comando.ejecutar();
      return true;
    }
    return false;
  }

  puedeDeshacer() {
    return this.indiceComandoActual >= 0;
  }

  puedeRehacer() {
    return this.indiceComandoActual < this.historialComandos.length - 1;
  }

  obtenerHistorial() {
    return this.historialComandos.map((cmd, index) => ({
      comando: cmd.constructor.name,
      ejecutado: index <= this.indiceComandoActual
    }));
  }
}

// Diferentes tipos de tareas
class FabricaTareas {
  crearTarea(tipo, datosBase) {
    switch (tipo.toLowerCase()) {
      case 'basica':
        return new TareaBasica(datosBase);
      case 'con-fecha-limite':
        return new TareaConFechaLimite(datosBase);
      case 'recurrente':
        return new TareaRecurrente(datosBase);
      case 'con-subtareas':
        return new TareaConSubtareas(datosBase);
      default:
        throw new Error(`Tipo de tarea '${tipo}' no soportado`);
    }
  }
}

// Tipos de tareas
class TareaBasica {
  constructor({ id, titulo, descripcion = '', prioridad = 'media' }) {
    this.id = id;
    this.titulo = titulo;
    this.descripcion = descripcion;
    this.prioridad = prioridad;
    this.completada = false;
    this.fechaCreacion = new Date();
    this.tipo = 'basica';
  }

  completar() {
    this.completada = true;
    return true;
  }

  obtenerInformacion() {
    return {
      id: this.id,
      titulo: this.titulo,
      descripcion: this.descripcion,
      prioridad: this.prioridad,
      completada: this.completada,
      tipo: this.tipo,
      fechaCreacion: this.fechaCreacion
    };
  }
}

class TareaConFechaLimite extends TareaBasica {
  constructor(datos) {
    super(datos);
    this.fechaLimite = datos.fechaLimite;
    this.tipo = 'con-fecha-limite';
  }

  estaVencida() {
    return new Date() > this.fechaLimite && !this.completada;
  }

  diasRestantes() {
    const diferencia = this.fechaLimite - new Date();
    return Math.ceil(diferencia / (1000 * 60 * 60 * 24));
  }

  obtenerInformacion() {
    return {
      ...super.obtenerInformacion(),
      fechaLimite: this.fechaLimite,
      estaVencida: this.estaVencida(),
      diasRestantes: this.diasRestantes()
    };
  }
}

class TareaRecurrente extends TareaBasica {
  constructor(datos) {
    super(datos);
    this.intervalo = datos.intervalo || 'diario';
    this.ocurrencias = datos.ocurrencias || 1;
    this.ocurrenciaActual = 1;
    this.tipo = 'recurrente';
  }

  completar() {
    this.ocurrenciaActual++;
    if (this.ocurrenciaActual > this.ocurrencias) {
      this.completada = true;
    }
    return this.ocurrenciaActual <= this.ocurrencias;
  }

  obtenerInformacion() {
    return {
      ...super.obtenerInformacion(),
      intervalo: this.intervalo,
      ocurrencias: this.ocurrencias,
      ocurrenciaActual: this.ocurrenciaActual,
      progreso: `${this.ocurrenciaActual}/${this.ocurrencias}`
    };
  }
}

class TareaConSubtareas extends TareaBasica {
  constructor(datos) {
    super(datos);
    this.subtareas = datos.subtareas || [];
    this.tipo = 'con-subtareas';
  }

  agregarSubtarea(titulo, descripcion = '') {
    this.subtareas.push({
      id: Date.now(),
      titulo,
      descripcion,
      completada: false
    });
  }

  completarSubtarea(idSubtarea) {
    const subtarea = this.subtareas.find(st => st.id === idSubtarea);
    if (subtarea) {
      subtarea.completada = true;

      const todasCompletas = this.subtareas.every(st => st.completada);
      if (todasCompletas) {
        this.completada = true;
      }

      return true;
    }
    return false;
  }

  obtenerInformacion() {
    const subtareasCompletas = this.subtareas.filter(st => st.completada).length;
    return {
      ...super.obtenerInformacion(),
      subtareas: this.subtareas,
      progresoSubtareas: `${subtareasCompletas}/${this.subtareas.length}`
    };
  }
}

//PatrOn Command para Undo/Redo
class ComandoCrearTarea {
  constructor(gestor, tipo, datos) {
    this.gestor = gestor;
    this.tipo = tipo;
    this.datos = datos;
    this.tareaCreada = null;
  }

  ejecutar() {
    this.tareaCreada = this.gestor.crearTarea(this.tipo, this.datos);
  }

  deshacer() {
    if (this.tareaCreada) {
      this.gestor.eliminarTarea(this.tareaCreada.id);
    }
  }
}

class ComandoEliminarTarea {
  constructor(gestor, idTarea) {
    this.gestor = gestor;
    this.idTarea = idTarea;
    this.tareaEliminada = null;
  }

  ejecutar() {
    this.tareaEliminada = { ...this.gestor.obtenerTarea(this.idTarea) };
    this.gestor.eliminarTarea(this.idTarea);
  }

  deshacer() {
    if (this.tareaEliminada) {
      this.gestor.tareas.set(this.idTarea, this.tareaEliminada);
      this.gestor.notificar('tarea_creada', this.tareaEliminada);
    }
  }
}

class ComandoActualizarTarea {
  constructor(gestor, idTarea, cambios) {
    this.gestor = gestor;
    this.idTarea = idTarea;
    this.cambios = cambios;
    this.estadoAnterior = null;
  }

  ejecutar() {
    const tarea = this.gestor.obtenerTarea(this.idTarea);
    if (tarea) {
      this.estadoAnterior = { ...tarea };
      this.gestor.actualizarTarea(this.idTarea, this.cambios);
    }
  }

  deshacer() {
    if (this.estadoAnterior) {
      this.gestor.actualizarTarea(this.idTarea, this.estadoAnterior);
    }
  }
}

class ComandoCompletarTarea {
  constructor(gestor, idTarea) {
    this.gestor = gestor;
    this.idTarea = idTarea;
    this.estadoAnterior = false;
  }

  ejecutar() {
    const tarea = this.gestor.obtenerTarea(this.idTarea);
    if (tarea) {
      this.estadoAnterior = tarea.completada;
      tarea.completada = true;
      this.gestor.notificar('tarea_actualizada', tarea);
    }
  }

  deshacer() {
    const tarea = this.gestor.obtenerTarea(this.idTarea);
    if (tarea) {
      tarea.completada = this.estadoAnterior;
      this.gestor.notificar('tarea_actualizada', tarea);
    }
  }
}

//Patron Strategy para filtrado
class EstrategiaFiltrado {
  filtrar(tareas) {
    throw new Error('Método filtrar debe ser implementado');
  }
}

class FiltrarPorPrioridad extends EstrategiaFiltrado {
  constructor(prioridad) {
    super();
    this.prioridad = prioridad;
  }

  filtrar(tareas) {
    return tareas.filter(t => t.prioridad === this.prioridad);
  }
}

class FiltrarPorEstado extends EstrategiaFiltrado {
  constructor(completada) {
    super();
    this.completada = completada;
  }

  filtrar(tareas) {
    return tareas.filter(t => t.completada === this.completada);
  }
}

class FiltrarPorFechaLimite extends EstrategiaFiltrado {
  constructor(dias) {
    super();
    this.dias = dias;
  }

  filtrar(tareas) {
    return tareas.filter(t => {
      if (t.tipo === 'con-fecha-limite') {
        return t.diasRestantes() <= this.dias && !t.completada;
      }
      return false;
    });
  }
}

class FiltrarPorTipo extends EstrategiaFiltrado {
  constructor(tipo) {
    super();
    this.tipo = tipo;
  }

  filtrar(tareas) {
    return tareas.filter(t => t.tipo === this.tipo);
  }
}

class FiltrarPorTexto extends EstrategiaFiltrado {
  constructor(texto) {
    super();
    this.texto = texto.toLowerCase();
  }

  filtrar(tareas) {
    return tareas.filter(t => 
      t.titulo.toLowerCase().includes(this.texto) ||
      t.descripcion.toLowerCase().includes(this.texto)
    );
  }
}

class FiltradorTareas {
  constructor(estrategia) {
    this.estrategia = estrategia;
  }

  setEstrategia(estrategia) {
    this.estrategia = estrategia;
  }

  filtrar(tareas) {
    return this.estrategia.filtrar(tareas);
  }

  filtrarMultiple(tareas, estrategias) {
    let resultado = tareas;
    for (const estrategia of estrategias) {
      resultado = estrategia.filtrar(resultado);
    }
    return resultado;
  }
}

//Patron para funcionalidades adicionales
class TareaDecorator {
    constructor(tarea) {
    this._tarea = tarea;
  }

  get tarea() {
    return this._tarea;
  }

  get id() { return this._tarea.id; }
  get titulo() { return this._tarea.titulo; }
  get descripcion() { return this._tarea.descripcion; }
  get prioridad() { return this._tarea.prioridad; }
  get completada() { return this._tarea.completada; }
  set completada(val) { this._tarea.completada = val; }
  get tipo() { return this._tarea.tipo; }
  get fechaCreacion() { return this._tarea.fechaCreacion; }
  get fechaLimite() { return this._tarea.fechaLimite; }
  get subtareas() { return this._tarea.subtareas; }

  completar() {
    return this._tarea.completar();
  }

  agregarSubtarea(titulo, descripcion) {
    if (this._tarea.agregarSubtarea) {
      return this._tarea.agregarSubtarea(titulo, descripcion);
    }
  }

  completarSubtarea(id) {
    if (this._tarea.completarSubtarea) {
      return this._tarea.completarSubtarea(id);
    }
  }

  estaVencida() {
    if (this._tarea.estaVencida) {
      return this._tarea.estaVencida();
    }
    return false;
  }

  diasRestantes() {
    if (this._tarea.diasRestantes) {
      return this._tarea.diasRestantes();
    }
    return null;
  }

  obtenerInformacion() {
    return this._tarea.obtenerInformacion();
  }
}

class NotificacionEmailDecorator extends TareaDecorator {
  constructor(tarea, email) {
    super(tarea);
    this.email = email;
    this.emailsEnviados = [];
  }

  completar() {
    const resultado = this.tarea.completar();
    if (resultado) {
      this.enviarEmail('completada');
    }
    return resultado;
  }

  enviarEmail(tipo) {
    const email = {
      destinatario: this.email,
      asunto: `Tarea ${tipo}: ${this.tarea.titulo}`,
      cuerpo: `La tarea "${this.tarea.titulo}" ha sido ${tipo}.`,
      fecha: new Date(),
      tipo
    };
    
    this.emailsEnviados.push(email);
    console.log(`Email enviado a ${this.email}: Tarea ${tipo}`);
    return email;
  }

  notificarRecordatorio() {
    return this.enviarEmail('recordatorio');
  }

  obtenerInformacion() {
    return {
      ...this.tarea.obtenerInformacion(),
      notificacionEmail: true,
      email: this.email,
      emailsEnviados: this.emailsEnviados.length
    };
  }
}

class IntegracionCalendarioDecorator extends TareaDecorator {
  constructor(tarea, calendarioId) {
    super(tarea);
    this.calendarioId = calendarioId;
    this.eventosCalendario = [];
  }

  agregarACalendario() {
    const evento = {
      id: `evento_${Date.now()}`,
      calendarioId: this.calendarioId,
      titulo: this.tarea.titulo,
      descripcion: this.tarea.descripcion,
      fecha: this.tarea.fechaLimite || new Date(),
      fechaCreacion: new Date(),
      sincronizado: true
    };

    this.eventosCalendario.push(evento);
    console.log(`Tarea agregada al calendario ${this.calendarioId}`);
    return evento;
  }

  actualizarEnCalendario() {
    if (this.eventosCalendario.length > 0) {
      const ultimoEvento = this.eventosCalendario[this.eventosCalendario.length - 1];
      ultimoEvento.actualizado = new Date();
      console.log(`Evento actualizado en calendario ${this.calendarioId}`);
      return ultimoEvento;
    }
    return null;
  }

  eliminarDeCalendario() {
    if (this.eventosCalendario.length > 0) {
      const evento = this.eventosCalendario.pop();
      evento.eliminado = true;
      console.log(`Evento eliminado del calendario ${this.calendarioId}`);
      return evento;
    }
    return null;
  }

  obtenerInformacion() {
    return {
      ...this.tarea.obtenerInformacion(),
      integracionCalendario: true,
      calendarioId: this.calendarioId,
      eventosCalendario: this.eventosCalendario.length
    };
  }
}

class RecordatorioDecorator extends TareaDecorator {
  constructor(tarea, recordatorios = []) {
    super(tarea);
    this.recordatorios = recordatorios;
  }

  agregarRecordatorio(diasAntes, hora = '09:00') {
    this.recordatorios.push({
      id: Date.now(),
      diasAntes,
      hora,
      enviado: false,
      fechaCreacion: new Date()
    });
  }

  verificarRecordatorios() {
    const ahora = new Date();
    const recordatoriosPendientes = [];

    this.recordatorios.forEach(rec => {
      if (!rec.enviado && this.tarea.fechaLimite) {
        const fechaRecordatorio = new Date(this.tarea.fechaLimite);
        fechaRecordatorio.setDate(fechaRecordatorio.getDate() - rec.diasAntes);
        
        if (ahora >= fechaRecordatorio) {
          rec.enviado = true;
          recordatoriosPendientes.push(rec);
          console.log(`Recordatorio: ${this.tarea.titulo} - ${rec.diasAntes} días antes`);
        }
      }
    });

    return recordatoriosPendientes;
  }

  obtenerInformacion() {
    return {
      ...this.tarea.obtenerInformacion(),
      recordatorios: this.recordatorios.length,
      recordatoriosPendientes: this.recordatorios.filter(r => !r.enviado).length
    };
  }
}

class EtiquetasDecorator extends TareaDecorator {
  constructor(tarea, etiquetas = []) {
    super(tarea);
    this.etiquetas = etiquetas;
  }

  agregarEtiqueta(etiqueta) {
    if (!this.etiquetas.includes(etiqueta)) {
      this.etiquetas.push(etiqueta);
    }
  }

  eliminarEtiqueta(etiqueta) {
    const index = this.etiquetas.indexOf(etiqueta);
    if (index !== -1) {
      this.etiquetas.splice(index, 1);
    }
  }

  tieneEtiqueta(etiqueta) {
    return this.etiquetas.includes(etiqueta);
  }

  obtenerInformacion() {
    return {
      ...this.tarea.obtenerInformacion(),
      etiquetas: this.etiquetas
    };
  }
}

//Observadores
class ObservadorConsola {
  notificar(evento, datos) {
    const timestamp = new Date().toLocaleTimeString();
    console.log(`[${timestamp}] ${evento}:`, datos.titulo || datos.id);
  }
}

class ObservadorEstadisticas {
  constructor() {
    this.eventos = [];
  }

  notificar(evento, datos) {
    this.eventos.push({ evento, datos, timestamp: new Date() });
  }

  obtenerEstadisticas() {
    return {
      totalEventos: this.eventos.length,
      eventosPorTipo: this.eventos.reduce((acc, e) => {
        acc[e.evento] = (acc[e.evento] || 0) + 1;
        return acc;
      }, {})
    };
  }

  limpiar() {
    this.eventos = [];
  }
}

// Demostración completa del sistema
console.log('SISTEMA COMPLETO DE GESTIÓN DE TAREAS - DEMOSTRACIÓN\n');

const gestor = new GestorTareas();

const observadorConsola = new ObservadorConsola();
const observadorEstadisticas = new ObservadorEstadisticas();

gestor.suscribir(observadorConsola);
gestor.suscribir(observadorEstadisticas);

console.log('=== 1. PATRÓN COMMAND - UNDO/REDO ===\n');

const comandoCrear1 = new ComandoCrearTarea(gestor, 'basica', {
  titulo: 'Aprender JavaScript',
  descripcion: 'Completar curso de fundamentos',
  prioridad: 'alta'
});

const comandoCrear2 = new ComandoCrearTarea(gestor, 'con-fecha-limite', {
  titulo: 'Entregar proyecto',
  descripcion: 'Proyecto final del módulo',
  prioridad: 'alta',
  fechaLimite: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
});

const comandoCrear3 = new ComandoCrearTarea(gestor, 'recurrente', {
  titulo: 'Hacer ejercicio',
  descripcion: '30 minutos diarios',
  prioridad: 'media',
  intervalo: 'diario',
  ocurrencias: 7
});

gestor.ejecutarComando(comandoCrear1);
gestor.ejecutarComando(comandoCrear2);
gestor.ejecutarComando(comandoCrear3);

console.log('\nTareas creadas:', gestor.obtenerTareas().length);

const tareaId = comandoCrear1.tareaCreada.id;
const comandoCompletar = new ComandoCompletarTarea(gestor, tareaId);
gestor.ejecutarComando(comandoCompletar);

console.log('\nTarea completada. Puede deshacer:', gestor.puedeDeshacer());

console.log('\nDeshaciendo última operación...');
gestor.undo();
console.log('Tarea está completada:', gestor.obtenerTarea(tareaId).completada);

console.log('\nRehaciendo operación...');
gestor.redo();
console.log('Tarea está completada:', gestor.obtenerTarea(tareaId).completada);

console.log('\nHistorial de comandos:');
console.log(gestor.obtenerHistorial());

console.log('\n=== 2. PATRÓN STRATEGY - FILTRADO ===\n');

const todasTareas = gestor.obtenerTareas();

const filtrador = new FiltradorTareas(new FiltrarPorEstado(false));
const tareasPendientes = filtrador.filtrar(todasTareas);
console.log('Tareas pendientes:', tareasPendientes.length);

filtrador.setEstrategia(new FiltrarPorPrioridad('alta'));
const tareasAlta = filtrador.filtrar(todasTareas);
console.log('Tareas de alta prioridad:', tareasAlta.length);

filtrador.setEstrategia(new FiltrarPorTipo('recurrente'));
const tareasRecurrentes = filtrador.filtrar(todasTareas);
console.log('Tareas recurrentes:', tareasRecurrentes.length);

filtrador.setEstrategia(new FiltrarPorTexto('ejercicio'));
const tareasEjercicio = filtrador.filtrar(todasTareas);
console.log('Tareas con "ejercicio":', tareasEjercicio.length);

console.log('\nFiltrado múltiple (pendientes + alta prioridad):');
const filtroMultiple = filtrador.filtrarMultiple(todasTareas, [
  new FiltrarPorEstado(false),
  new FiltrarPorPrioridad('alta')
]);
console.log('Resultado:', filtroMultiple.length);
filtroMultiple.forEach(t => console.log(`  - ${t.titulo}`));

console.log('\n=== 3. PATRÓN DECORATOR - FUNCIONALIDADES ===\n');

const comandoTareaDecorada = new ComandoCrearTarea(gestor, 'con-fecha-limite', {
  titulo: 'Reunión importante',
  descripcion: 'Reunión con el equipo',
  prioridad: 'alta',
  fechaLimite: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
});
gestor.ejecutarComando(comandoTareaDecorada);

let tareaDecorada = comandoTareaDecorada.tareaCreada;

console.log('Aplicando decorador de email...');
tareaDecorada = new NotificacionEmailDecorator(tareaDecorada, 'usuario@example.com');
tareaDecorada.notificarRecordatorio();

console.log('\nAplicando decorador de calendario...');
tareaDecorada = new IntegracionCalendarioDecorator(tareaDecorada, 'CAL-001');
tareaDecorada.agregarACalendario();

console.log('\nAplicando decorador de recordatorios...');
tareaDecorada = new RecordatorioDecorator(tareaDecorada);
tareaDecorada.agregarRecordatorio(2, '09:00');
tareaDecorada.agregarRecordatorio(1, '15:00');

console.log('\nAplicando decorador de etiquetas...');
tareaDecorada = new EtiquetasDecorator(tareaDecorada, ['trabajo', 'urgente']);
tareaDecorada.agregarEtiqueta('equipo');

console.log('\nInformación de tarea decorada:');
console.log(tareaDecorada.obtenerInformacion());

console.log('\n=== 4. COMBINANDO TODOS LOS PATRONES ===\n');

const comandoTareaCompleja = new ComandoCrearTarea(gestor, 'con-subtareas', {
  titulo: 'Lanzamiento de producto',
  descripcion: 'Preparar lanzamiento del nuevo producto',
  prioridad: 'alta'
});
gestor.ejecutarComando(comandoTareaCompleja);

let tareaCompleja = comandoTareaCompleja.tareaCreada;

tareaCompleja.agregarSubtarea('Preparar material de marketing');
tareaCompleja.agregarSubtarea('Coordinar con ventas');
tareaCompleja.agregarSubtarea('Configurar sistema de pedidos');

tareaCompleja = new NotificacionEmailDecorator(tareaCompleja, 'equipo@example.com');

tareaCompleja.notificarRecordatorio(); 

tareaCompleja = new IntegracionCalendarioDecorator(tareaCompleja, 'CAL-PROD');

tareaCompleja.agregarACalendario();

tareaCompleja = new RecordatorioDecorator(tareaCompleja); 
tareaCompleja = new EtiquetasDecorator(tareaCompleja, ['producto', 'lanzamiento', 'crítico']);


console.log('Tarea compleja creada con múltiples decoradores');
console.log(tareaCompleja.obtenerInformacion());

console.log('\n=== 5. ESTADÍSTICAS FINALES ===\n');

console.log('Estadísticas del gestor:');
console.log(gestor.obtenerEstadisticas());

console.log('\nEstadísticas de eventos:');
console.log(observadorEstadisticas.obtenerEstadisticas());

console.log('\nHistorial de comandos:');
const historial = gestor.obtenerHistorial();
historial.forEach((item, index) => {
  console.log(`${index + 1}. ${item.comando} - ${item.ejecutado ? 'Ejecutado' : 'Deshecho'}`);
});

console.log('\n=== 6. DEMOSTRACIÓN DE UNDO/REDO AVANZADO ===\n');

console.log('Creando más tareas para demostrar undo/redo...');

const cmd1 = new ComandoCrearTarea(gestor, 'basica', {
  titulo: 'Tarea Undo 1',
  prioridad: 'baja'
});

const cmd2 = new ComandoCrearTarea(gestor, 'basica', {
  titulo: 'Tarea Undo 2',
  prioridad: 'media'
});

gestor.ejecutarComando(cmd1);
gestor.ejecutarComando(cmd2);

console.log('Total de tareas:', gestor.obtenerTareas().length);

console.log('\nDeshaciendo 2 operaciones...');
gestor.undo();
gestor.undo();
console.log('Total de tareas después de undo:', gestor.obtenerTareas().length);

console.log('\nRehaciendo 1 operación...');
gestor.redo();
console.log('Total de tareas después de redo:', gestor.obtenerTareas().length);

console.log('\nSistema completado exitosamente');
console.log('Patrones implementados: Singleton, Factory, Observer, Command, Strategy, Decorator');