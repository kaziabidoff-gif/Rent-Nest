import "./surfaces.css";
import { Icon, type IconName } from "../icons/icon";

export type Tone = "sage" | "sand" | "forest" | "soft" | "plain";

/** Round icon chip used at the top of tiles and cards. Charcoal on Sage/Sand/Soft for contrast; Forest tone is White on Forest. */
export function IconBadge({
  name,
  tone = "sage",
  size = 44,
}: {
  name: IconName;
  tone?: Tone;
  size?: 36 | 44 | 52;
}) {
  return (
    <span className={`icon-badge tone-${tone} s${size}`} aria-hidden="true">
      <Icon name={name} size={size === 36 ? 18 : size === 44 ? 22 : 26} />
    </span>
  );
}
