// Short-lived visual effects: goal confetti, kicked-up grass, ball trails and
// the crowd's excitement level, which the renderer reads to bounce the fans.
export function createParticles(random) {
  const list = [];
  let excitement = 0; // 0..1, decays; the crowd bounces harder while it is high

  const CONFETTI_COLORS = ['#ffd23f', '#ff4757', '#2f7bff', '#2ed573', '#ff7f50', '#ecccff', '#ffffff'];

  return {
    get excitement() {
      return excitement;
    },
    update(dt) {
      excitement = Math.max(0, excitement - dt * 0.25);
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const p = list[i];
        p.life -= dt;
        if (p.life <= 0) {
          list.splice(i, 1);
          continue;
        }
        p.vy += (p.gravity ?? 0) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.spin !== undefined) p.rot += p.spin * dt;
      }
    },
    draw(ctx) {
      for (const p of list) {
        const a = Math.max(0, Math.min(1, p.life / p.maxLife));
        ctx.save();
        ctx.globalAlpha = a;
        if (p.kind === 'confetti') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        } else if (p.kind === 'grass') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'ring') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size + (p.maxLife - p.life) * 260, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    },
    goalBurst(x, y, count = 160) {
      excitement = 1;
      for (let i = 0; i < count; i += 1) {
        const angle = random() * Math.PI * 2;
        const speed = 120 + random() * 420;
        list.push({
          kind: 'confetti',
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 160,
          gravity: 420,
          size: 5 + random() * 7,
          color: CONFETTI_COLORS[Math.floor(random() * CONFETTI_COLORS.length)],
          rot: random() * Math.PI,
          spin: (random() - 0.5) * 12,
          life: 1.6 + random() * 1.2,
          maxLife: 2.8,
        });
      }
      list.push({ kind: 'ring', x, y, vx: 0, vy: 0, gravity: 0, size: 12, color: '#ffffff', life: 0.7, maxLife: 0.7 });
    },
    grassKick(x, y, dirX, dirY) {
      for (let i = 0; i < 7; i += 1) {
        list.push({
          kind: 'grass',
          x: x + (random() - 0.5) * 10,
          y: y + (random() - 0.5) * 10,
          vx: dirX * 60 + (random() - 0.5) * 90,
          vy: dirY * 60 + (random() - 0.5) * 90 - 30,
          gravity: 260,
          size: 2 + random() * 3,
          color: random() < 0.5 ? '#7ed957' : '#4caf50',
          life: 0.45 + random() * 0.25,
          maxLife: 0.7,
        });
      }
    },
    ballTrail(x, y) {
      list.push({
        kind: 'grass',
        x,
        y,
        vx: 0,
        vy: 0,
        gravity: 0,
        size: 4,
        color: '#ffffff',
        life: 0.18,
        maxLife: 0.18,
      });
    },
    clear() {
      list.length = 0;
      excitement = 0;
    },
  };
}
