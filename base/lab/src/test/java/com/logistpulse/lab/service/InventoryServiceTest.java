package com.logistpulse.lab.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.logistpulse.lab.api.ApiException;
import com.logistpulse.lab.api.dto.OrderInput;
import com.logistpulse.lab.api.dto.PackLine;
import com.logistpulse.lab.domain.InventoryEvent;
import com.logistpulse.lab.domain.PurchaseStatus;
import com.logistpulse.lab.domain.StockItem;
import com.logistpulse.lab.domain.StockMovement;
import com.logistpulse.lab.repo.InventoryEventRepository;
import com.logistpulse.lab.repo.PackingJobRepository;
import com.logistpulse.lab.repo.StockItemRepository;
import com.logistpulse.lab.repo.StockMovementRepository;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:h2:mem:inventory-service-test",
    "spring.jpa.hibernate.ddl-auto=create-drop",
    "lab.packing.box-capacity=10"
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class InventoryServiceTest {

    @Autowired InventoryService inventory;
    @Autowired OrderService orders;
    @Autowired StockItemRepository stock;
    @Autowired StockMovementRepository movements;
    @Autowired InventoryEventRepository events;
    @Autowired PackingJobRepository jobs;

    @Test
    void receivingPurchaseRequiresApprovalAndAddsStockExactlyOnce() {
        String sku = "SKU-01";
        int initial = inventory.getStock(sku).getOnHand();
        var proposal = inventory.proposePurchaseOrder("buy-01", sku, 6, "planner");
        var repeat = inventory.proposePurchaseOrder("buy-01", sku, 6, "planner");
        long id = proposal.value().getId();
        assertThat(proposal.created()).isTrue();
        assertThat(proposal.value().getStatus()).isEqualTo(PurchaseStatus.PROPOSED);
        assertThat(repeat.created()).isFalse();
        assertThat(repeat.value().getId()).isEqualTo(id);
        assertThatThrownBy(() -> inventory.receive(id))
                .isInstanceOfSatisfying(ApiException.class, error -> assertThat(error.getStatus()).isEqualTo(409));
        assertThat(inventory.getStock(sku).getOnHand()).isEqualTo(initial);
        assertThat(movements.count()).isZero();
        assertThat(events.count()).isZero();

        var approved = inventory.approve(id, "supervisor");
        assertThat(approved.getStatus()).isEqualTo(PurchaseStatus.APPROVED);
        assertThat(approved.getApprovedBy()).isEqualTo("supervisor");
        assertThat(inventory.receive(id).getStatus()).isEqualTo(PurchaseStatus.RECEIVED);
        assertThatThrownBy(() -> inventory.receive(id))
                .isInstanceOfSatisfying(ApiException.class, error -> assertThat(error.getStatus()).isEqualTo(409));
        assertThat(inventory.getStock(sku).getOnHand()).isEqualTo(initial + 6);
        assertThat(movements.findAll()).singleElement().satisfies(movement -> {
            assertThat(movement.getKind()).isEqualTo("RECEIPT");
            assertThat(movement.getQty()).isEqualTo(6);
            assertThat(movement.getRef()).isEqualTo("PO-" + id);
        });
        assertThat(events.findAll()).extracting(InventoryEvent::getType).containsExactly("purchase.received");
    }

    @Test
    void repeatingPackingReusesJobWithoutDeductingStockAgain() {
        String order = "LP-PACK01";
        String sku = "SKU-01";
        orders.create(new OrderInput(order, "QA", 3, 0));
        int initial = inventory.getStock(sku).getOnHand();
        var lines = List.of(new PackLine(sku, 2));

        var first = inventory.pack("pack-01", order, lines);
        var repeat = inventory.pack("pack-01", order, lines);
        assertThat(first.created()).isTrue();
        assertThat(repeat.created()).isFalse();
        assertThat(repeat.value().getId()).isEqualTo(first.value().getId());
        assertThat(first.value().getBoxCount()).isEqualTo(1);
        assertThat(inventory.getStock(sku).getOnHand()).isEqualTo(initial - 2);
        assertThat(movements.findAll()).extracting(StockMovement::getQty).containsExactly(-2);
        assertThat(events.findAll()).extracting(InventoryEvent::getType).containsExactly("order.packed");
    }

    @Test
    void oversizedPieceRollsBackStockMovementsAndOutbox() {
        String order = "LP-PACK02";
        String oversized = "SKU-OVERSIZE";
        String regular = "SKU-01";
        orders.create(new OrderInput(order, "QA", 3, 0));
        stock.save(new StockItem(oversized, "Nonstandard piece", 11, 3, 10, 2, 3));
        int initial = inventory.getStock(regular).getOnHand();
        var lines = List.of(new PackLine(regular, 2), new PackLine(oversized, 1));

        assertThatThrownBy(() -> inventory.pack("pack-02", order, lines))
                .isInstanceOfSatisfying(ApiException.class, error -> assertThat(error.getStatus()).isEqualTo(422));
        assertThat(inventory.getStock(regular).getOnHand()).isEqualTo(initial);
        assertThat(inventory.getStock(oversized).getOnHand()).isEqualTo(3);
        assertThat(movements.count()).isZero();
        assertThat(events.count()).isZero();
        assertThat(jobs.findByOrderCode(order)).isEmpty();
    }
}
