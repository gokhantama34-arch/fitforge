package com.fitforge.app

import com.android.billingclient.api.Purchase
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ReleaseGuardrailsTest {

    @Test
    fun proSkuConstantsMatchBackendContract() {
        assertEquals("fitforge_pro_monthly", BillingRules.SKU_MONTHLY)
        assertEquals("fitforge_pro_yearly", BillingRules.SKU_YEARLY)
        assertTrue(BillingRules.isSupportedSku("fitforge_pro_monthly"))
        assertTrue(BillingRules.isSupportedSku("fitforge_pro_yearly"))
        assertFalse(BillingRules.isSupportedSku("unknown_sku"))
    }

    @Test
    fun unacknowledgedPurchasedSubscriptionRequiresAcknowledgement() {
        assertTrue(
            BillingRules.needsAcknowledgement(
                purchaseState = Purchase.PurchaseState.PURCHASED,
                isAcknowledged = false
            )
        )
        assertFalse(
            BillingRules.needsAcknowledgement(
                purchaseState = Purchase.PurchaseState.PURCHASED,
                isAcknowledged = true
            )
        )
        assertFalse(
            BillingRules.needsAcknowledgement(
                purchaseState = Purchase.PurchaseState.PENDING,
                isAcknowledged = false
            )
        )
    }

    @Test
    fun pendingOrFailedAckPurchaseMustNeverUnlockPro() {
        assertFalse(BillingRules.shouldUnlockPurchase(Purchase.PurchaseState.PENDING, true))
        assertFalse(BillingRules.shouldUnlockPurchase(Purchase.PurchaseState.PURCHASED, false))
        assertTrue(BillingRules.shouldUnlockPurchase(Purchase.PurchaseState.PURCHASED, true))
    }

    @Test
    fun releaseBuildMustNeverExposeDebugProFlag() {
        // When run via testReleaseUnitTest, BuildConfig.DEBUG MUST be false
        if (!BuildConfig.DEBUG) {
            assertFalse(BillingRules.allowDebugProToggle(BuildConfig.DEBUG))
        } else {
            assertTrue(BillingRules.allowDebugProToggle(BuildConfig.DEBUG))
        }
    }
}
