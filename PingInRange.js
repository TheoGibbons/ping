/**
 * This class is used to check if there's a ping in the specified range
 *
 * This is a fairly trivial problem, but I was getting major performance hit from the function.
 * So, I've split it into its own class to isolate the problem.
 * I've sped it up considerably, but the code is now spaghetti.
 * So, let's keep all the spaghetti in this class, and keep the rest of the code clean.
 */
class PingInRange {

    pingTimestampsSent

    pingTimestampsSentCurrentIndex = 0;

    constructor(pings) {
        this.pingTimestampsSent = pings

            // We only need the timestamps, so we can discard the rest of the data
            .map(ping => ping.timePingWasSent)

        // We sort the timestamps
        // pings are actually sorted before reaching here, so there is no need to do it here
        // .sort((a, b) => a - b);
        ;
    }

    /**
     * Helper function to check if there's a ping in the specified range
     */
    pingInRange(start, end) {

        // Both V1 and V2 are equivalent

        // V1 is very easy to understand
        // return this.pingInRangeV1(start, end);

        // V2 is significantly faster
        return this.pingInRangeV2(start, end);

    }

    /**
     * Helper function to check if there's a ping in the specified range
     */
    pingInRangeV1(start, end) {
        for (const timestamp of new Set(this.pingTimestampsSent)) {
            if (timestamp >= start && timestamp <= end) {
                return true;
            }
        }
        return false;
    }

    /**
     * Because we start at minX and end at maxX, we can use an ordered cache and keep the index of the last checked element
     *
     * This function and the fancy cache is simply the equivalent to this code, but faster:
     *         for (const timestamp of new Set(this.pings.map(ping => ping.timePingWasSent))) {
     *             if (timestamp >= start && timestamp <= end) {
     *                 return true;
     *             }
     *         }
     *         return false;
     *
     */
    pingInRangeV2(start, end) {

        for (let i = this.pingTimestampsSentCurrentIndex; i < this.pingTimestampsSent.length; i++) {
            const timestamp = this.pingTimestampsSent[i];

            if (timestamp >= start && timestamp <= end) {
                return true;
            }

            if (timestamp > end) {
                // We've gone too far, so stop looking
                break;
            }

            if (timestamp < start) {
                // the period covered by timestamp has been checked, so update the index so we never check it again

                this.pingTimestampsSentCurrentIndex = i;
            }

        }
        return false;
    }

}