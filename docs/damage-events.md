# Damage events

The order of the events when damage is dealt, starting in `DealDamageAction.getEvent()`. Each level is nested in the one above.

```
onDamageDealt
-- !ForcedInterrupt: onDamageApplied: armor, "prevent all damage" effects, cards like Embrace
-- -- onDamagePrevented, which lowers the amount
-- !Interrupt: onDamageApplied, optional cards like Barrier & Particle Shield
-- onDamageApplied (only if there is damage left)
-- -- onAddToken
-- -- killerEvent (new window)
-- -- -- !Interrupt: onCardDestroyed, "when this unit is destroyed" e.g. Gilder
-- -- -- onCardDestroyed
-- -- -- -- whenCardDestroyed
-- -- -- -- -- !ForcedInterrupt: onCardLeavesPlay, Overkill ability
-- -- -- -- -- onCardLeavesPlay
-- -- -- !Reaction: onCardDestroyed, "after a unit is destroyed", e.g. Chant of Revenge
```

Reaction handlers happen after all the sub-events resolve, not just after the event opens.
