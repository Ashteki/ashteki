const GameAction = require('./GameAction');

class SequentialForEachAction extends GameAction {
    setDefaultProperties() {
        this.num = 0;
        this.forEach = [];
    }

    setup() {
        if (typeof this.forEach !== 'function' && !Array.isArray(this.forEach)) {
            this.forEach = [this.forEach];
        }

        // this.effectMsg = 'do several things';
    }

    hasLegalTarget(context) {
        this.update(context);
        return (this.num > 0 || this.forEach.length > 0) && !!this.action;
    }

    canAffect() {
        return true;
    }

    getEventArray(context) {
        return [
            super.createEvent('unnamedEvent', { context: context }, () => {
                if (typeof this.forEach === 'function') {
                    this.forEach = this.forEach(context);
                }
                if (this.forEach.length > 0) {
                    for (let element of this.forEach) {
                        let action = this.action;
                        if (typeof action === 'function') {
                            action = action(element);
                        }

                        context.game.queueSimpleStep(() => {
                            action.setDefaultTarget(() => element);
                            action.preEventHandler(context);
                        });
                        context.game.queueSimpleStep(() =>
                            context.game.openEventWindow(action.getEventArray(context))
                        );
                    }
                } else {
                    for (let i = 0; i < this.num; i++) {
                        context.game.queueSimpleStep(() => {
                            // the repeats still to come after this one, so a bot choosing this
                            // one's target can count them (Reverberate's damage, a point at a time)
                            context.repeatsLeft = this.num - 1 - i;
                            this.action.preEventHandler(context);
                        });
                        context.game.queueSimpleStep(() =>
                            context.game.openEventWindow(this.action.getEventArray(context))
                        );
                    }

                    context.game.queueSimpleStep(() => {
                        delete context.repeatsLeft;
                    });
                }
            })
        ];
    }
}

module.exports = SequentialForEachAction;
