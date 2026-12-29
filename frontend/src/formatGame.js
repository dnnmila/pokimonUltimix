// Duración y fecha de una partida, como se leen en la portada y en estadísticas.
export const formatTime = (seconds) => {
    const total = Math.max(0, Math.floor(seconds || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    if (h > 0) return `${h} h ${m} min`;
    if (m > 0) return `${m} min`;
    return `${total} s`;
};

export const formatDate = (value) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }) +
        ' · ' + date.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
};
